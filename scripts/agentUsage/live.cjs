// What each hook saves, and whether its process should stay on as the watcher.
const { agentIdOf, ceoWorkingWrite, jobFromHook, UNTITLED } = require('./jobs.cjs')

/**
 * `state` is changed before anything slow, so the watcher stops writing a job
 * the moment it ends, and a start never saves over a finish.
 */
const handleHook = async (input, { state, now = new Date(), wait, save }) => {
    if (!state) return false
    const event = input.hook_event_name
    const read = () => jobFromHook(input, { now, wait })

    if (event === 'SubagentStart') {
        const id = agentIdOf(input)
        state.startAgent(id, {})
        const write = await read()
        if (!write) state.stopAgent(id)
        // Gone already: it stopped while we were reading.
        if (!write || !state.agent(id)) return false
        state.startAgent(id, { agentType: input.agent_type, isUntitled: write.data.title === UNTITLED })
        await save([write])

        // The team's first use can come in the middle of a turn, after the prompt hook.
        const ceo = state.ceo()
        if (ceo?.isSaved || ceo?.isWorking === false) return true
        const working = await ceoWorkingWrite(input, { now })
        if (working && state.ceo()?.isWorking !== false) {
            state.setCeo({ isWorking: true, isSaved: true })
            await save([working])
        }
        return true
    }

    if (event === 'UserPromptSubmit') {
        state.setCeo({ isWorking: true, isSaved: false })
        const write = await read()
        if (!write || !state.ceo()?.isWorking) return false
        state.setCeo({ isWorking: true, isSaved: true })
        await save([write])
        return true
    }

    if (event === 'SubagentStop') state.stopAgent(agentIdOf(input))
    if (event === 'Stop') state.setCeo({ ...state.ceo(), isWorking: false })
    const write = await read()
    // A new prompt or a resume during the wait makes this finish out of date.
    const isOutdated =
        (event === 'Stop' && state.ceo()?.isWorking) || (event === 'SubagentStop' && state.agent(agentIdOf(input)))
    await save(write && !isOutdated ? [write] : [])
    return false
}

module.exports = { handleHook }
