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
// With a finish that can't be saved, offline.
const GIVE_UP_MS = 3 * 60 * 60_000
// A wait that took this much longer than asked: the computer was asleep.
const SLEEP_MS = 60_000
const FIGURES = ['tokensByDay', 'cacheByDay', 'activeSeconds']

// EPERM means it is there but not ours.
const isRunningProcess = (pid) => {
    try {
        process.kill(pid, 0)
        return true
    } catch (error) {
        return error.code !== 'ESRCH'
    }
}

const watch = async ({ state, sessionId, transcript, now = Date.now, wait, update, saveFinished, savePackets, isAlive = isRunningProcess }) => {
    const followers = new Map()
    // What each job was last sent. A new job's figures are all empty.
    const sent = new Map()
    const sentPackets = new Map()
    // Jobs whose Claude process was gone at the last look.
    const orphans = new Map()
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
            claudePid: info.claudePid,
            isStillWorking: () => {
                const current = state.agent(id)
                return Boolean(current) && current.since === info.since && current.claudePid === info.claudePid
            },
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
                claudePid: ceo.claudePid,
                isStillWorking: () => {
                    const current = state.ceo()
                    return Boolean(current?.isWorking) && current.since === ceo.since && current.claudePid === ceo.claudePid
                },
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

    /** A Claude process that ends runs no hook. One more pass lets a last Stop hook land. */
    const finishOrphans = async () => {
        for (const job of runningJobs()) {
            const { path, claudePid, since } = job
            if (!Number.isSafeInteger(claudePid) || claudePid <= 0 || isAlive(claudePid)) continue
            const run = `${since}:${claudePid}`
            if (orphans.get(path) !== run) orphans.set(path, run)
            else if (state.beat()) await finish(job).catch(() => {})
        }
    }

    if (!state.takeLock()) return
    let changedAt = now()
    // A prompt may be newer than anything the transcript shows yet.
    const quietFor = () => {
        const starts = [state.ceo(), ...state.runningAgents().map(([, info]) => info)].map((job) => job?.since ?? 0)
        return now() - Math.max(changedAt, ...starts)
    }

    for (;;) {
        const running = state.runningAgents().length + (state.ceo()?.isWorking ? 1 : 0)
        const every = running > BUSY_JOBS ? BUSY_EVERY_MS : EVERY_MS
        const waitedFrom = now()
        await wait(every)
        const slept = now() - waitedFrom - every
        if (slept > SLEEP_MS) changedAt += slept
        if (!state.beat()) return
        const isLast = isOver()
        if (await pass()) changedAt = now()
        if (saveFinished) await finishOrphans()

        // Quiet this long, whatever is still marked as running was cut off. One that
        // can't be saved stays marked, for the next pass to try again.
        const isQuiet = quietFor() >= QUIET_MS
        if (isQuiet) for (const job of runningJobs()) await finish(job).catch(() => {})
        const isDone = isLast || (isQuiet && !runningJobs().length)
        if (!isDone && quietFor() < GIVE_UP_MS) continue

        state.releaseLock()
        // A hook that saw our lock a moment ago has left the watching to us.
        if (isOver() || quietFor() >= QUIET_MS || !state.takeLock()) return
    }
}

module.exports = { watch }
