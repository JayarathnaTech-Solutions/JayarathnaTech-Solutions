// Keeps a session's figures moving while the team works. It only ever writes
// figures and a missing name, never the status or end, so it can't undo a finish.
const { createFollower } = require('./follow.cjs')
const { readMeta, subagentFiles, ceoPath } = require('./jobs.cjs')
const { whoIs } = require('./parse.cjs')

const EVERY_MS = 20_000
const QUIET_MS = 30 * 60_000
const LIMIT_MS = 3 * 60 * 60_000
const FIGURES = ['tokensByDay', 'cacheByDay', 'activeSeconds']

const watch = async ({ state, sessionId, transcript, now = Date.now, wait, update }) => {
    const followers = new Map()
    // What each job was last sent. A new job's figures are all empty.
    const sent = new Map()
    const session = transcript.replace(/\.jsonl$/, '')

    const isOver = () => !state.ceo()?.isWorking && !state.runningAgents().length

    const titleOf = async (id, { agentType }) => {
        const meta = await readMeta(subagentFiles(session, id).meta)
        return meta ? whoIs(agentType, meta.description)?.title : ''
    }

    /** True if the transcript grew. */
    const send = async ({ path, file, options, isStillWorking, title }) => {
        if (!followers.has(path)) followers.set(path, createFollower(file, options))
        // Not on disk yet.
        const read = await followers.get(path).read().catch(() => null)
        if (!read?.figures) return false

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
        return read.isChanged
    }

    const pass = async () => {
        const jobs = state.runningAgents().map(([id, info]) => ({
            path: `agentJobs/${id}`,
            file: subagentFiles(session, id).transcript,
            isStillWorking: () => Boolean(state.agent(id)),
            title: info.isUntitled ? () => titleOf(id, info) : undefined,
        }))
        const ceo = state.ceo()
        if (ceo?.isWorking && ceo.isSaved) {
            jobs.push({
                path: ceoPath(sessionId),
                file: transcript,
                options: { isCeo: true },
                isStillWorking: () => Boolean(state.ceo()?.isWorking),
            })
        }

        let isChanged = false
        for (const job of jobs) isChanged = (await send(job)) || isChanged
        return isChanged
    }

    if (!state.takeLock()) return
    const startedAt = now()
    let changedAt = startedAt

    for (;;) {
        await wait(EVERY_MS)
        if (!state.beat()) return
        const isLast = isOver()
        if (await pass()) changedAt = now()

        const isQuiet = now() - changedAt >= QUIET_MS
        if (!isLast && !isQuiet && now() - startedAt < LIMIT_MS) continue

        if (isQuiet) {
            // Whatever is still marked as running was cut off.
            for (const [id] of state.runningAgents()) state.stopAgent(id)
            state.setCeo({ ...state.ceo(), isWorking: false })
        }
        state.releaseLock()
        // A hook that saw our lock a moment ago has left the watching to us.
        if (!isLast || isOver() || !state.takeLock()) return
    }
}

module.exports = { watch }
