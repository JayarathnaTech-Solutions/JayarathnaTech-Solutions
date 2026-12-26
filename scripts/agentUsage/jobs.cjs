// Turns transcripts on this computer into the documents to save.
const { createReadStream } = require('node:fs')
const { readdir, readFile } = require('node:fs/promises')
const path = require('node:path')
const { createInterface } = require('node:readline')
const { createTranscript, whoIs } = require('./parse.cjs')

const CEO_TITLE = 'Ran the team'
const CEO_WORKING_TITLE = 'Running the team'
const TEAM_PROMPT = /^\s*\/(jayarathnatechsolutions:)?team\b/
const UNTITLED = 'Job in progress'
const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/
// A transcript is written a little behind the hook that reports on it.
const WRITE_LAG_MS = 3000

const readTranscript = async (file, options) => {
    const transcript = createTranscript(options)
    for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) transcript.add(line)
    const figures = transcript.result()
    return figures && { ...figures, packets: transcript.packets() }
}

const readMeta = async (file) => {
    try {
        return JSON.parse(await readFile(file, 'utf8'))
    } catch {
        return null
    }
}

const NO_PACKETS = {
    packets: [],
    totals: { in: { count: 0, size: 0 }, out: { count: 0, size: 0 }, kinds: {}, filesRead: 0, filesChanged: 0, skills: [] },
}

/** The whole `agentPackets` document of a job. */
const packetsWrite = (id, agent, { packets, totals }, updatedAt) => ({
    path: `agentPackets/${id}`,
    data: { agent, updatedAt, packets: packets.map((packet) => ({ ...packet, at: new Date(packet.at) })), totals },
})

/**
 * The contract's fields and nothing else; `packets` is the job's other
 * document, saved apart. A finished job's is dated by its end.
 */
const jobWrite = (id, { agent, title }, figures, status, updatedAt = new Date(figures.endedAt)) => ({
    packets: packetsWrite(id, agent, figures.packets ?? NO_PACKETS, updatedAt),
    path: `agentJobs/${id}`,
    data: {
        agent,
        title,
        status,
        startedAt: new Date(figures.startedAt),
        endedAt: status === 'done' ? new Date(figures.endedAt) : null,
        activeSeconds: figures.activeSeconds,
        tokensByDay: figures.tokensByDay,
        cacheByDay: figures.cacheByDay,
        model: figures.model,
        // When this stretch of work began, if the job had an earlier one.
        ...(status === 'working' && figures.resumedAt && { resumedAt: new Date(figures.resumedAt) }),
    },
})

const noFigures = (now) => ({ startedAt: now.toISOString(), activeSeconds: 0, tokensByDay: {}, cacheByDay: {}, model: '' })

const ceoPath = (sessionId) => `agentJobs/ashen-${sessionId.slice(0, 8)}`

const ceoWrite = async (sessionId, file) => {
    const figures = await readTranscript(file, { isCeo: true })
    return figures && jobWrite(ceoPath(sessionId).split('/')[1], { agent: 'ashen', title: CEO_TITLE }, figures, 'done')
}

/**
 * Ashen at work, or null in a session that hasn't used the team. `resumedAt`
 * is left out for the transcript's last prompt, when no new one has been sent.
 */
const ceoWorkingWrite = async ({ session_id: sessionId, transcript_path: file, prompt }, { now, resumedAt }) => {
    let figures = await readTranscript(file, { isCeo: true }).catch(() => null)
    // The team command itself isn't on disk yet when it is the first prompt.
    if (!figures && TEAM_PROMPT.test(prompt ?? '')) figures = noFigures(now)
    if (!figures) return null
    const stretch = { ...figures, resumedAt: resumedAt ?? figures.resumedAt ?? figures.startedAt }
    return jobWrite(ceoPath(sessionId).split('/')[1], { agent: 'ashen', title: CEO_WORKING_TITLE }, stretch, 'working', now)
}

const agentIdOf = (input) => String(input.agent_id ?? '').replace(/^agent-/, '')

const subagentFiles = (session, id) => {
    const base = path.join(session, 'subagents', `agent-${id}`)
    return { meta: `${base}.meta.json`, transcript: `${base}.jsonl` }
}

const agentFromHook = async (input, { now, wait }) => {
    const id = agentIdOf(input)
    if (!SAFE_ID.test(id)) return null
    const isStart = input.hook_event_name === 'SubagentStart'
    const files = subagentFiles(input.transcript_path.replace(/\.jsonl$/, ''), id)

    // The job's name may not be on disk yet when it has only just started.
    let meta = await readMeta(files.meta)
    for (let attempt = 0; isStart && !meta && attempt < 5; attempt++) {
        await wait(500)
        meta = await readMeta(files.meta)
    }

    const who = whoIs(input.agent_type, meta?.description)
    if (!who) return null

    if (!isStart) {
        await wait(WRITE_LAG_MS)
        const figures = await readTranscript(input.agent_transcript_path ?? files.transcript)
        return figures && jobWrite(id, who, figures, 'done')
    }

    // A resumed job already has figures, which must not be saved over with zeros.
    const soFar = await readTranscript(files.transcript).catch(() => null)
    // One that has replied before is being resumed.
    const isResumed = Object.keys(soFar?.tokensByDay ?? {}).length > 0
    const figures = { ...(soFar ?? noFigures(now)), resumedAt: isResumed ? now.toISOString() : null }
    return jobWrite(id, { ...who, title: who.title || UNTITLED }, figures, 'working', now)
}

/** The write a hook calls for, or null. */
const jobFromHook = async (input, { now = new Date(), wait }) => {
    const { hook_event_name: event, session_id: sessionId, transcript_path: transcript } = input
    if (!SAFE_ID.test(sessionId ?? '') || typeof transcript !== 'string') return null

    if (event === 'SubagentStart' || event === 'SubagentStop') return agentFromHook(input, { now, wait })
    if (event === 'UserPromptSubmit') return ceoWorkingWrite(input, { now, resumedAt: now.toISOString() })
    if (event !== 'Stop') return null

    await wait(WRITE_LAG_MS)
    return ceoWrite(sessionId, transcript)
}

const list = (folder) => readdir(folder, { withFileTypes: true }).catch(() => [])

const pastAgentJobs = async (session) => {
    const writes = []
    for (const { name } of await list(path.join(session, 'subagents'))) {
        const id = /^agent-(.+)\.meta\.json$/.exec(name)?.[1]
        if (!id || !SAFE_ID.test(id)) continue
        const files = subagentFiles(session, id)
        const meta = await readMeta(files.meta)
        const who = meta && whoIs(meta.agentType, meta.description)
        if (!who) continue
        const figures = await readTranscript(files.transcript).catch(() => null)
        if (figures) writes.push(jobWrite(id, who, figures, figures.finished || meta.finished ? 'done' : 'working'))
    }
    return writes
}

/** Every company job in Claude Code's `projects` folder, oldest first. */
const findPastJobs = async (projects) => {
    const writes = []
    for (const project of await list(projects)) {
        if (!project.isDirectory()) continue
        const folder = path.join(projects, project.name)
        for (const entry of await list(folder)) {
            if (entry.isDirectory()) {
                writes.push(...(await pastAgentJobs(path.join(folder, entry.name))))
            } else if (entry.name.endsWith('.jsonl')) {
                const write = await ceoWrite(entry.name.slice(0, -'.jsonl'.length), path.join(folder, entry.name))
                // Stopped before its first reply: nothing to list.
                if (write && Object.keys(write.data.tokensByDay).length) writes.push(write)
            }
        }
    }
    return writes.sort((a, b) => a.data.startedAt - b.data.startedAt)
}

module.exports = { jobFromHook, findPastJobs, packetsWrite, readMeta, subagentFiles, ceoWorkingWrite, ceoPath, agentIdOf, UNTITLED }
