// Turns transcripts on this computer into the documents to save.
const { createReadStream } = require('node:fs')
const { readdir, readFile } = require('node:fs/promises')
const path = require('node:path')
const { createInterface } = require('node:readline')
const { createTranscript, whoIs } = require('./parse.cjs')

const CEO_TITLE = 'Ran the team'
const UNTITLED = 'Job in progress'
const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/
// A transcript is written a little behind the hook that reports on it.
const WRITE_LAG_MS = 3000

const readTranscript = async (file, options) => {
    const transcript = createTranscript(options)
    for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) transcript.add(line)
    return transcript.result()
}

const readMeta = async (file) => {
    try {
        return JSON.parse(await readFile(file, 'utf8'))
    } catch {
        return null
    }
}

/** The contract's fields and nothing else. */
const jobWrite = (id, { agent, title }, figures, status) => ({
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
    },
})

const ceoWrite = async (sessionId, file) => {
    const figures = await readTranscript(file, { isCeo: true })
    if (!figures || !Object.keys(figures.tokensByDay).length) return null
    return jobWrite(`ashen-${sessionId.slice(0, 8)}`, { agent: 'ashen', title: CEO_TITLE }, figures, 'done')
}

const subagentFiles = (session, id) => {
    const base = path.join(session, 'subagents', `agent-${id}`)
    return { meta: `${base}.meta.json`, transcript: `${base}.jsonl` }
}

const agentFromHook = async (input, { now, wait }) => {
    const id = String(input.agent_id ?? '').replace(/^agent-/, '')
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
    const figures = soFar ?? { startedAt: now.toISOString(), activeSeconds: 0, tokensByDay: {}, cacheByDay: {}, model: '' }
    return jobWrite(id, { ...who, title: who.title || UNTITLED }, figures, 'working')
}

/** The write a hook calls for, or null. */
const jobFromHook = async (input, { now = new Date(), wait }) => {
    const { hook_event_name: event, session_id: sessionId, transcript_path: transcript } = input
    if (!SAFE_ID.test(sessionId ?? '') || typeof transcript !== 'string') return null

    if (event === 'SubagentStart' || event === 'SubagentStop') return agentFromHook(input, { now, wait })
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
                if (write) writes.push(write)
            }
        }
    }
    return writes.sort((a, b) => a.data.startedAt - b.data.startedAt)
}

module.exports = { jobFromHook, findPastJobs, readMeta, subagentFiles }
