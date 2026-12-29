// What one job received and sent. Text and contents are only measured, never
// kept: a packet is a kind, a name from names.cjs, a size and a time.
const { createHash } = require('node:crypto')
const path = require('node:path')
const { whoIs } = require('./who.cjs')
const { createNames, OUTSIDE } = require('./names.cjs')

const NEWEST = 150
const BYTES_PER_TOKEN = 3
// About what the largest picture costs: that goes by its width and height, not its file size.
const TOKENS_PER_PICTURE = 5000
const SKILL_FILE = /[/\\]skills[/\\]jayarathnatechsolutions[/\\]library[/\\][a-z]+[/\\]([A-Za-z0-9_-]+)[/\\]SKILL\.md$/
const SKILL_LIBRARY = /[/\\]skills[/\\]jayarathnatechsolutions[/\\]library[/\\]/
const READS_SKILL_FILE = /\b(cat|sed|head|tail|awk|less)\b[^\n;|&]*\/SKILL\.md/
const NAMED_FOLDER = /([A-Za-z0-9_-]{1,80})\/SKILL\.md/g
const BRACED_FOLDERS = /\{([^{}]*)\}\/SKILL\.md/g
const LOOP = /\bfor\s+(\w+)\s+in\s([^;]*?)[;\n]\s*do\b/g
const LOOPED_FOLDER = /\$\{?(\w+)\}?["']?\/SKILL\.md/g
// The largest group in the catalogue. More at once is the library being set up or checked, not an agent reading.
const MOST_SKILLS_AT_ONCE = 20
// The searches above slow down with length, and a slow one would hold up the hook.
const LONGEST_SEARCHED = 30_000
const CHANGES = { Edit: 'new_string', Write: 'content', NotebookEdit: 'new_source' }
// The harness's own bookkeeping, which would crowd out the real work.
const BOOKKEEPING = /^(TodoWrite$|mcp__ccd_turn__)/
// Harness lines that stand where a typed message would.
const NOT_TYPED = /^\s*(\[Request interrupted|<local-command|<task-notification|<system-reminder)/

const blocksOf = (content) => (Array.isArray(content) ? content : [])
const textOf = (content) => (typeof content === 'string' ? content : blocksOf(content).map((block) => block.text ?? '').join(''))

const bytesOf = (content) => {
    if (typeof content === 'string') return Buffer.byteLength(content)
    return blocksOf(content).reduce((total, block) => {
        if (block.type === 'image') return total + Math.floor(((block.source?.data?.length ?? 0) * 3) / 4)
        return total + Buffer.byteLength(block.text ?? '')
    }, 0)
}

/** The most tokens something can have cost. */
const mostTokens = (content) => {
    const pictures = blocksOf(content).filter((block) => block.type === 'image').length
    return Math.ceil(Buffer.byteLength(textOf(content)) / BYTES_PER_TOKEN) + pictures * TOKENS_PER_PICTURE
}

const shortId = (key) => createHash('sha1').update(key).digest('base64url').slice(0, 12)

const noTotals = () => ({
    in: { count: 0, size: 0 },
    out: { count: 0, size: 0 },
    kinds: {},
    filesRead: new Set(),
    filesChanged: new Set(),
    skills: new Set(),
})

/** `isCeo` reads a main session, where messages come from the owner and agents report back. */
const createCollector = ({ isCeo = false, names = createNames() } = {}) => {
    // Kept through a reset: who an agent id is, and what was already counted.
    const agents = new Map()
    const reported = new Set()
    const seen = new Set()
    let packets, totals, calls, root, isBriefed
    // Received since the last reply, and what the present reply took in.
    let waiting, taken, replyId

    const reset = () => {
        packets = []
        totals = noTotals()
        calls = new Map()
        waiting = []
        taken = []
        root = null
        isBriefed = false
        replyId = undefined
    }
    reset()

    const count = (packet, by) => {
        const side = totals[packet.direction]
        side.count += by
        side.size += by * packet.size
        totals.kinds[packet.kind] = (totals.kinds[packet.kind] ?? 0) + by
        if (!totals.kinds[packet.kind]) delete totals.kinds[packet.kind]
    }

    const emit = (key, time, { direction, kind, name = '', with: other, size, most = Math.ceil(size / BYTES_PER_TOKEN) }) => {
        const id = shortId(key)
        if (seen.has(id)) return null
        seen.add(id)
        const packet = { id, at: time, direction, kind, name, ...(other && { with: other }), size }
        packets.push(packet)
        if (packets.length > NEWEST) packets.shift()
        count(packet, 1)
        if (direction === 'in') waiting.push({ packet, most })
        return packet
    }

    const retract = (packet) => {
        count(packet, -1)
        packets = packets.filter((other) => other !== packet)
    }

    const fileCall = (tool, input, cwd) => {
        const file = input.file_path ?? input.notebook_path
        const skill = tool === 'Read' && typeof file === 'string' && names.skill(SKILL_FILE.exec(file)?.[1])
        if (skill) return { kind: 'skill', name: skill }
        const name = names.path(file, root, cwd)
        // Different files are told apart by their full path, also outside the project.
        const key = typeof file === 'string' && (name || name === OUTSIDE) ? path.resolve(cwd ?? '/', file) : null
        return { kind: tool === 'Read' ? 'file' : 'change', name, key }
    }

    // Agents often read several skills in one loop, so the ids can stand apart from
    // the path. Any other word of the command may be a skill's id by chance.
    const skillsRead = (command) => {
        if (typeof command !== 'string' || command.length > LONGEST_SEARCHED) return []
        if (!SKILL_LIBRARY.test(command) || !READS_SKILL_FILE.test(command)) return []
        const looped = new Set([...command.matchAll(LOOPED_FOLDER)].map((found) => found[1]))
        const folders = [
            ...[...command.matchAll(LOOP)].filter((found) => looped.has(found[1])).map((found) => found[2]),
            ...[...command.matchAll(BRACED_FOLDERS), ...command.matchAll(NAMED_FOLDER)].map((found) => found[1]),
        ]
        const words = new Set(folders.join(' ').match(/[A-Za-z0-9_-]+/g))
        const skills = [...words].filter((word) => names.skill(word))
        return skills.length > MOST_SKILLS_AT_ONCE ? [] : skills
    }

    const shellCall = (command) => {
        const skills = skillsRead(command)
        return skills.length ? { kind: 'skill', name: skills.join(', '), skills } : { kind: 'command', name: names.command(command) }
    }

    const browserAddress = (input) =>
        input.url ?? blocksOf(input.actions).find((action) => action?.name === 'navigate')?.input?.url

    /** What a tool call will be when its result comes back. */
    const describe = (tool, input, cwd) => {
        if (tool === 'Read') return { direction: 'in', ...fileCall(tool, input, cwd) }
        if (CHANGES[tool]) return { direction: 'out', ...fileCall(tool, input, cwd), size: bytesOf(input[CHANGES[tool]] ?? '') }
        if (tool === 'Bash') return { direction: 'in', ...shellCall(input.command) }
        if (tool === 'Grep' || tool === 'Glob') return { direction: 'in', kind: 'search' }
        if (tool === 'WebSearch') return { direction: 'in', kind: 'web' }
        if (tool === 'WebFetch') return { direction: 'in', kind: 'web', name: names.host(input.url) }
        if (/^mcp__.*(chrome|browser)/i.test(tool)) return { direction: 'in', kind: 'browser', name: names.host(browserAddress(input)) }
        if (tool === 'Skill') return { direction: 'in', kind: 'skill', name: names.skill(input.skill) }
        if (tool === 'AskUserQuestion') return { direction: 'in', kind: 'message', with: 'owner' }
        return { direction: 'in', kind: 'other' }
    }

    // What this job says to someone else, known as soon as it is said.
    const outgoing = (tool, input) => {
        if (tool === 'Agent' || tool === 'Task') {
            return { kind: 'brief', with: whoIs(input.subagent_type, input.description)?.agent, size: bytesOf(input.prompt ?? '') }
        }
        if (tool === 'SubagentHandback') return { kind: 'report', with: 'ashen', size: bytesOf(input.message ?? '') }
        if (tool === 'SendMessage') {
            const other = agents.get(input.to) ?? (isCeo ? undefined : 'ashen')
            return { kind: 'message', with: other, size: bytesOf(input.message ?? input.content ?? '') }
        }
        return null
    }

    const called = (line, block) => {
        const { id, name: tool = '', input = {} } = block
        if (!id || BOOKKEEPING.test(tool)) return
        root ??= names.rootOf(line.cwd)
        const said = outgoing(tool, input)
        calls.set(
            id,
            said
                ? { tool, with: said.with, sent: emit(id, line.timestamp, { direction: 'out', ...said }) }
                : { tool, ...describe(tool, input, line.cwd) },
        )
    }

    const launched = (line, id, call, content) => {
        const result = line.toolUseResult ?? {}
        if (result.agentId && call.with) agents.set(result.agentId, call.with)
        // Otherwise the report comes later, as a message.
        if (result.status === 'completed' && result.handback !== 'send') {
            emit(`${id}:report`, line.timestamp, { direction: 'in', kind: 'report', with: call.with, size: bytesOf(content) })
        }
    }

    const returned = (line, block) => {
        const id = block.tool_use_id
        const call = calls.get(id)
        if (!call) return
        calls.delete(id)
        const size = bytesOf(block.content)
        const isRefused = Boolean(line.toolDenialKind) || textOf(block.content).startsWith('<tool_use_error>')

        if (call.sent !== undefined) {
            if (call.sent && (isRefused || block.is_error)) retract(call.sent)
            else if (call.tool === 'Agent' || call.tool === 'Task') launched(line, id, call, block.content)
            return
        }

        const isFile = call.kind === 'file' || call.kind === 'change'
        // Only the error came back: nothing was read or changed.
        if (isRefused || (block.is_error && (isFile || call.kind === 'skill'))) {
            emit(id, line.timestamp, { direction: 'in', kind: 'other', size })
            return
        }
        const { direction, kind, name, key } = call
        const packet = emit(id, line.timestamp, {
            direction,
            kind,
            name,
            with: call.with,
            size: direction === 'out' ? call.size : size,
            most: mostTokens(block.content),
        })
        if (!packet) return
        if (kind === 'file' && key) totals.filesRead.add(shortId(key))
        if (kind === 'change' && key) totals.filesChanged.add(shortId(key))
        if (kind === 'skill') for (const skill of call.skills ?? [name]) if (skill) totals.skills.add(skill)
    }

    const notified = (line, content) => {
        const agentId = /<task-id>([^<]+)<\/task-id>/.exec(textOf(content))?.[1]
        const result = /<result>([\s\S]*)<\/result>/.exec(textOf(content))?.[1]
        // Most are about background commands, or a report that already came as a message.
        if (!agents.has(agentId) || reported.has(agentId) || result === undefined) return
        emit(`${agentId}:${line.timestamp}`, line.timestamp, {
            direction: 'in',
            kind: 'report',
            with: agents.get(agentId),
            size: bytesOf(result),
        })
    }

    const received = (line, content, origin, key) => {
        const add = (kind, other, size = bytesOf(content)) =>
            emit(key, line.timestamp, { direction: 'in', kind, with: other, size, most: mostTokens(content) })

        if (!isCeo) {
            if (!isBriefed && !line.isMeta) {
                isBriefed = true
                add('brief', 'ashen')
            } else if (origin?.kind === 'coordinator' || (!line.isMeta && (!origin || origin.kind === 'human'))) {
                add('message', 'ashen')
            }
            return
        }
        if (origin?.kind === 'peer') {
            const other = agents.get(origin.from) ?? whoIs(origin.name, '')?.agent
            if (origin.handback) reported.add(origin.from)
            emit(origin.handbackToolUseId ?? key, line.timestamp, {
                direction: 'in',
                kind: origin.handback ? 'report' : 'message',
                with: other,
                size: bytesOf(origin.handbackReportText ?? content),
            })
        } else if (origin?.kind === 'task-notification') {
            if (!line.attachment?.reportPointer) notified(line, content)
        } else if (origin?.kind === 'human' || (!origin && !line.isMeta && !NOT_TYPED.test(textOf(content)))) {
            add('message', 'owner')
        }
    }

    const share = (usage) => {
        const tokens = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
        const total = taken.reduce((sum, { most }) => sum + most, 0)
        if (!tokens || !total) return
        // The reply can also hold the system prompt, or the whole talk cached again.
        for (const { packet, most } of taken) packet.tokens = Math.min(Math.round((tokens * most) / total), most)
    }

    /** A transcript line of this job, in order. */
    const see = (line) => {
        const key = line.uuid ?? `${line.type}:${line.timestamp}:${line.message?.id ?? ''}`
        if (line.type === 'attachment') {
            const queued = line.attachment
            if (queued?.type !== 'queued_command') return
            // Other queued lines are background the harness adds, not messages to the job.
            const known = isCeo ? ['human', 'peer', 'task-notification'] : ['coordinator']
            if (known.includes(queued.origin?.kind)) received(line, queued.prompt, queued.origin, queued.source_uuid ?? key)
            return
        }

        const { content, id, model, usage } = line.message ?? {}
        if (line.type === 'assistant') {
            if (usage && model !== '<synthetic>') {
                // One reply is on several lines, with results between them.
                if (id !== replyId) {
                    replyId = id
                    taken = waiting
                    waiting = []
                }
                share(usage)
            }
            for (const block of blocksOf(content)) if (block.type === 'tool_use') called(line, block)
            return
        }

        const results = blocksOf(content).filter((block) => block.type === 'tool_result')
        for (const block of results) returned(line, block)
        if (!results.length && !line.isCompactSummary) received(line, content, line.origin, key)
    }

    const snapshot = () => ({
        packets: packets.map((packet) => ({ ...packet })),
        totals: {
            in: { ...totals.in },
            out: { ...totals.out },
            kinds: { ...totals.kinds },
            filesRead: totals.filesRead.size,
            filesChanged: totals.filesChanged.size,
            skills: [...totals.skills],
        },
    })

    return { see, reset, snapshot }
}

module.exports = { createCollector }
