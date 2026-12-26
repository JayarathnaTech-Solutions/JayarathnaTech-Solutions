// What a Claude Code transcript says about one job. Pure: no files, no network,
// so Jest can read it. Only counts and times ever leave here, never content.

const AGENT_BY_ROLE = {
    designer: 'senuri',
    frontend: 'kavindu',
    backend: 'tharindu',
    qa: 'nethmi',
    devops: 'isuru',
    finance: 'dilini',
    hr: 'sachini',
    reviewer: 'ruwan',
}
const TYPE_PREFIX = 'jayarathnatechsolutions:'
const NAME_PREFIX = /^(Ashen|Senuri|Kavindu|Tharindu|Nethmi|Isuru|Dilini|Sachini|Ruwan):\s*/
const TEAM_COMMAND = /<command-name>\/(jayarathnatechsolutions:)?team<\/command-name>/

/** Who did a subagent's job and what it was called, or null if it isn't ours. */
const whoIs = (agentType, description = '') => {
    const named = NAME_PREFIX.exec(description)
    const role = agentType?.startsWith(TYPE_PREFIX) ? agentType.slice(TYPE_PREFIX.length) : ''
    const agent = AGENT_BY_ROLE[role] ?? named?.[1].toLowerCase()
    if (!agent) return null
    return { agent, title: description.replace(NAME_PREFIX, '').slice(0, 200) }
}

const blocksOf = (content) => (Array.isArray(content) ? content : [])
const textOf = (content) => (typeof content === 'string' ? content : (blocksOf(content)[0]?.text ?? ''))

// Typed commands start the line; the same tags quoted inside a message don't count.
const isTeamCommand = (line) => {
    const text = textOf(line.message?.content)
    return line.type === 'user' && /^<command-(message|name)>/.test(text) && TEAM_COMMAND.test(text)
}

/** True where the main session hands a job to one of ours. */
const isTeamLaunch = (line) =>
    line.type === 'assistant' &&
    blocksOf(line.message?.content).some(
        (block) =>
            block.type === 'tool_use' &&
            ['Agent', 'Task'].includes(block.name) &&
            whoIs(block.input?.subagent_type, block.input?.description) !== null,
    )

const toDay = (date) =>
    [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

/**
 * Reads a transcript a line at a time, as some are 80 MB. A run starts at a
 * prompt and ends at the last message before the next, so the waits between
 * runs aren't counted. `isCeo` reads a main session without the subagents'
 * lines, from the run where the team was first called or used.
 */
const createTranscript = ({ isCeo = false } = {}) => {
    const runs = []
    // By message id: one reply is written on several lines, and the last is right.
    const replies = new Map()
    let isCounting = !isCeo
    let isFinished = false

    const add = (raw) => {
        let line
        try {
            line = JSON.parse(raw)
        } catch {
            return
        }
        if (line.type !== 'user' && line.type !== 'assistant') return
        if (isCeo && line.isSidechain) return
        const time = new Date(line.timestamp)
        if (Number.isNaN(time.getTime())) return
        const { content, id, model, usage, stop_reason: stopReason } = line.message ?? {}

        const isToolResult = blocksOf(content).some((block) => block.type === 'tool_result')
        const isPrompt = line.type === 'user' && !isToolResult && !line.isCompactSummary && (!line.isMeta || isFinished)
        if (isPrompt) {
            // Until the team is used, only the run in hand is kept.
            if (!isCounting) {
                runs.length = 0
                replies.clear()
            }
            runs.push({ start: time, end: time })
            isFinished = false
        }

        // Anything before the first prompt was carried over from the parent.
        const run = runs.at(-1)
        if (!run) return
        if (time > run.end) run.end = time
        if (!isCounting) isCounting = isTeamCommand(line) || isTeamLaunch(line)

        if (line.type !== 'assistant') return
        isFinished = stopReason === 'end_turn' || blocksOf(content).some((block) => block.name === 'SubagentHandback')
        if (usage && model !== '<synthetic>') replies.set(id, { usage, model, time })
    }

    const result = () => {
        if (!isCounting || !runs.length) return null

        const tokensByDay = {}
        const cacheByDay = {}
        let model = ''
        for (const reply of replies.values()) {
            const day = toDay(reply.time)
            const { input_tokens = 0, cache_creation_input_tokens = 0, output_tokens = 0, cache_read_input_tokens = 0 } = reply.usage
            tokensByDay[day] = (tokensByDay[day] ?? 0) + input_tokens + cache_creation_input_tokens + output_tokens
            cacheByDay[day] = (cacheByDay[day] ?? 0) + cache_read_input_tokens
            model = reply.model
        }

        return {
            startedAt: runs[0].start.toISOString(),
            endedAt: runs.at(-1).end.toISOString(),
            resumedAt: runs.at(-1).start.toISOString(),
            activeSeconds: Math.round(runs.reduce((total, run) => total + (run.end - run.start), 0) / 1000),
            tokensByDay,
            cacheByDay,
            model,
            finished: isFinished,
        }
    }

    return { add, result }
}

const isPercent = (value) => value >= 0 && value <= 100

// A time without a zone would be read as this computer's, so it is refused.
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/

const timeOf = (text) => {
    const time = ISO_TIME.test(text ?? '') ? new Date(text) : null
    return time && !Number.isNaN(time.getTime()) ? time : null
}

/** What `limits` saves, or null. A reset time that can't be read is left out. */
const parseLimits = (fiveHour, weekly, fiveHourReset, weeklyReset) => {
    const [fiveHourPercent, weeklyPercent] = [fiveHour, weekly].map((text) => (text?.trim() ? Number(text) : NaN))
    if (!isPercent(fiveHourPercent) || !isPercent(weeklyPercent)) return null
    const fiveHourResetsAt = timeOf(fiveHourReset)
    const weeklyResetsAt = timeOf(weeklyReset)
    return {
        fiveHourPercent: Math.round(fiveHourPercent * 10) / 10,
        weeklyPercent: Math.round(weeklyPercent * 10) / 10,
        ...(fiveHourResetsAt && { fiveHourResetsAt }),
        ...(weeklyResetsAt && { weeklyResetsAt }),
    }
}

module.exports = { whoIs, createTranscript, parseLimits }
