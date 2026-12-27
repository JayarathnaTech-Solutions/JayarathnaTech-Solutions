// What each hook saves, and whether its process should stay on as the watcher.
const { agentIdOf, ceoWorkingWrite, jobFromHook, UNTITLED } = require('./jobs.cjs')

/** Saves a job and then its packets: losing those must not cost its figures or finish. */
const createJobSaver =
    ({ save, savePackets }) =>
    async ({ packets, ...job }) => {
        await save([job])
        try {
            await savePackets?.(packets)
        } catch {
            // The watcher or a backfill saves them another time.
        }
    }

// Anything but a plain process id is left out: 0 and below mean whole process groups.
const pidFrom = (value) => (/^[1-9]\d{0,9}$/.test(value ?? '') ? Number(value) : undefined)

/**
 * `state` is changed before anything slow, so the watcher stops writing a job
 * the moment it ends, and a start never saves over a finish.
 */
const handleHook = async (input, { state, now = new Date(), wait, save, savePackets, claudePid: pidText }) => {
    if (!state) return false
    const event = input.hook_event_name
    const read = () => jobFromHook(input, { now, wait })
    const saveJob = createJobSaver({ save, savePackets })
    const since = now.getTime()
    const claudePid = pidFrom(pidText)

    if (event === 'SubagentStart') {
        const id = agentIdOf(input)
        state.startAgent(id, { since, claudePid })
        const write = await read()
        if (!write) state.stopAgent(id)
        // Gone already: it stopped while we were reading.
        if (!write || !state.agent(id)) return false
        state.startAgent(id, { agent: write.data.agent, agentType: input.agent_type, isUntitled: write.data.title === UNTITLED, since, claudePid })
        await saveJob(write)

        // The team's first use can come in the middle of a turn, after the prompt hook.
        const ceo = state.ceo()
        // Ashen goes on in this process now, without a new prompt.
        if (ceo?.isWorking) state.setCeo({ ...ceo, claudePid })
        if (ceo?.isSaved || ceo?.isWorking === false) return true
        const working = await ceoWorkingWrite(input, { now })
        if (working && state.ceo()?.isWorking !== false) {
            state.setCeo({ ...state.ceo(), isWorking: true, isSaved: true, claudePid })
            await saveJob(working)
        }
        return true
    }

    if (event === 'UserPromptSubmit') {
        state.setCeo({ isWorking: true, isSaved: false, since, claudePid })
        const write = await read()
        if (!write || !state.ceo()?.isWorking) return false
        state.setCeo({ ...state.ceo(), isSaved: true })
        await saveJob(write)
        return true
    }

    if (event === 'SubagentStop') state.stopAgent(agentIdOf(input))
    if (event === 'Stop') state.setCeo({ ...state.ceo(), isWorking: false })
    const write = await read()
    // A new prompt or a resume during the wait makes this finish out of date.
    const isOutdated =
        (event === 'Stop' && state.ceo()?.isWorking) || (event === 'SubagentStop' && state.agent(agentIdOf(input)))
    if (write && !isOutdated) await saveJob(write)
    return false
}

module.exports = { handleHook, createJobSaver }
