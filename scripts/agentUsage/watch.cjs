// Keeps a session's figures and packets moving while the team works. To a running
// job it only writes figures and a missing name, never the status or end, so it
// can't undo a finish. A job that was cut off gets no hook, so its finish is
// saved from here. The packets document is its own, written whole.
const { createFollower } = require('./follow.cjs')
const { jobFromHook, readMeta, subagentFiles, ceoPath, packetsWrite } = require('./jobs.cjs')
const { whoIs } = require('./parse.cjs')

const EVERY_MS = 5000
// With more jobs than this running, half as often, to stay under the daily writes.
const BUSY_JOBS = 3
const BUSY_EVERY_MS = 10_000
// Within a minute even with the longest wait before the next pass.
const HEARTBEAT_MS = 50_000
const QUIET_MS = 30 * 60_000
const LIMIT_MS = 3 * 60 * 60_000
const FIGURES = ['tokensByDay', 'cacheByDay', 'activeSeconds']

const watch = async ({ state, sessionId, transcript, now = Date.now, wait, update, saveFinished, savePackets }) => {
    const followers = new Map()
    // What each job was last sent. A new job's figures are all empty.
    const sent = new Map()
    const sentPackets = new Map()
    const session = transcript.replace(/\.jsonl$/, '')

    const isOver = () => !state.ceo()?.isWorking && !state.runningAgents().length

    const titleOf = async (id, { agentType }) => {
        const meta = await readMeta(subagentFiles(session, id).meta)
        return meta ? whoIs(agentType, meta.description)?.title : ''
    }

    /** Writes a job's packets when they changed, or to show the script is alive. */
    const sendPackets = async ({ path, agent, isStillWorking }, follower, read) => {
        const body = JSON.stringify(read.packets)
        const last = sentPackets.get(path)
        if (last?.body === body && now() - last.at < HEARTBEAT_MS) return
        if (!isStillWorking()) return

        const write = ({ packets }) => {
            const document = packetsWrite(path.split('/')[1], agent, packets, new Date(now()))
            return savePackets(document.path, document.data)
        }
        try {
            await write(read)
            sentPackets.set(path, { body, at: now() })
            // Finished meanwhile: ours may have landed on the finished ones, so read it all again.
            if (!isStillWorking()) await write(await follower.read())
        } catch {
            // Offline: the next pass tries again.
        }
    }

    /** Saves a cut-off job as the hook it never got would have. */
    const finish = async ({ hook, stop, isStillWorking }) => {
        const input = { ...hook, session_id: sessionId, transcript_path: transcript }
        const write = await jobFromHook(input, { now: new Date(now()), wait: async () => {} })
        if (!isStillWorking()) return
        if (write) await saveFinished?.(write)
        // Only now, so a finish that couldn't be saved is tried again.
        if (isStillWorking()) stop()
    }

    /** True if the transcript grew. */
    const send = async (job) => {
        const { path, file, options, isStillWorking, title } = job
        if (!followers.has(path)) followers.set(path, createFollower(file, options))
        // Not on disk yet.
        const read = await followers.get(path).read().catch(() => null)
        if (!read?.figures) return false

        // A stop from before the job's newest prompt is over: that prompt may not be on disk yet.
        if (saveFinished && Date.parse(read.figures.interruptedAt) > (job.since ?? 0)) {
            // Offline: the next pass tries again.
            await finish(job).catch(() => {})
            return read.isChanged
        }

        const last = sent.get(path) ?? { tokensByDay: '{}', cacheByDay: '{}', activeSeconds: '0' }
        const next = Object.fromEntries(FIGURES.map((field) => [field, read.figures[field]]))
        const name = await title?.()
        if (name) next.title = name
        const changed = Object.entries(next).filter(([field, value]) => last[field] !== JSON.stringify(value))

        // Looked at last, as it may have finished while we were reading.
        if (changed.length && isStillWorking()) {
            try {
                await update(path, Object.fromEntries(changed))
                sent.set(path, { ...last, ...Object.fromEntries(changed.map(([field, value]) => [field, JSON.stringify(value)])) })
            } catch {
                // Offline or not saved yet: the next pass tries again.
            }
        }
        if (savePackets) await sendPackets(job, followers.get(path), read)
        return read.isChanged
    }

    const runningJobs = () => {
        const jobs = state.runningAgents().map(([id, info]) => ({
            path: `agentJobs/${id}`,
            agent: info.agent ?? whoIs(info.agentType)?.agent,
            file: subagentFiles(session, id).transcript,
            since: info.since,
            isStillWorking: () => Boolean(state.agent(id)) && state.agent(id).since === info.since,
            title: info.isUntitled ? () => titleOf(id, info) : undefined,
            hook: { hook_event_name: 'SubagentStop', agent_id: id, agent_type: info.agentType },
            stop: () => state.stopAgent(id),
        }))
        const ceo = state.ceo()
        if (ceo?.isWorking && ceo.isSaved) {
            jobs.push({
                path: ceoPath(sessionId),
                agent: 'ashen',
                file: transcript,
                options: { isCeo: true },
                since: ceo.since,
                isStillWorking: () => Boolean(state.ceo()?.isWorking) && state.ceo().since === ceo.since,
                hook: { hook_event_name: 'Stop' },
                stop: () => state.setCeo({ ...state.ceo(), isWorking: false }),
            })
        }
        return jobs
    }

    const pass = async () => {
        let isChanged = false
        for (const job of runningJobs()) {
            // A slow pass must not go on once another watcher has taken over.
            if (!state.beat()) break
            isChanged = (await send(job)) || isChanged
        }
        return isChanged
    }

    if (!state.takeLock()) return
    const startedAt = now()
    let changedAt = startedAt

    for (;;) {
        const running = state.runningAgents().length + (state.ceo()?.isWorking ? 1 : 0)
        await wait(running > BUSY_JOBS ? BUSY_EVERY_MS : EVERY_MS)
        if (!state.beat()) return
        const isLast = isOver()
        if (await pass()) changedAt = now()

        const isQuiet = now() - changedAt >= QUIET_MS
        if (!isLast && !isQuiet && now() - startedAt < LIMIT_MS) continue

        if (isQuiet) {
            // Whatever is still marked as running was cut off.
            for (const job of runningJobs()) await finish(job).catch(() => {})
            for (const [id] of state.runningAgents()) state.stopAgent(id)
            state.setCeo({ ...state.ceo(), isWorking: false })
        }
        state.releaseLock()
        // A hook that saw our lock a moment ago has left the watching to us.
        if (!isLast || isOver() || !state.takeLock()) return
    }
}

module.exports = { watch }
