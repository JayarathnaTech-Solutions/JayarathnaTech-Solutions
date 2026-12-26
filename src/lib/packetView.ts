// What the data view shows, worked out from the saved packets. Pure.
import { AGENTS } from './agentMetrics'
import { skillName } from './skillName'
import type { AgentKey, IAgentPacket, IAgentPackets, PacketKind } from '../types'

export interface IPacketLabel {
    main: string
    folder?: string
    /** Left out when `main` already says it. */
    kind?: string
}

export interface IPacketRow {
    /** Ids are only different within a job. */
    key: string
    jobId: string
    packet: IAgentPacket
}

export interface ITopPacket {
    key: string
    main: string
    /** The whole name, for the tooltip. */
    name: string
    kind: string
    tokens: number
    times: number
}

export const OUTSIDE = 'Outside the project'

const KINDS: Record<PacketKind, string> = {
    brief: 'brief',
    message: 'message',
    report: 'report',
    file: 'file',
    change: 'changed file',
    command: 'command result',
    web: 'web page',
    browser: 'browser page',
    search: 'search result',
    skill: 'skill',
    other: 'other',
}

const PLACES: Partial<Record<PacketKind, string>> = {
    file: 'The project’s files',
    change: 'The project’s files',
    command: 'A command on your computer',
    web: 'The web',
    browser: 'The browser',
    search: 'A search',
    skill: 'The agent’s skills',
}

const NAMELESS: Partial<Record<PacketKind, string>> = { search: 'Search result', command: 'Command result' }

// A command's first word or two says little to the owner; this is what it was for.
const PLAIN = new Map(
    Object.entries({
        'Read files': ['cat', 'sed', 'head', 'tail', 'awk', 'cut', 'wc', 'diff', 'jq'],
        'Searched files': ['ls', 'find', 'grep', 'rg', 'git grep', 'git ls-files'],
        'Ran tests': ['npx jest', 'npm test', 'npx vitest', 'npx playwright'],
        'Checked the code': ['npx tsc', 'npx eslint', 'npx prettier', 'eslint', 'tsc'],
        'Looked at changes in git': ['git status', 'git diff', 'git log', 'git show', 'git blame', 'git branch'],
        'Saved work in git': ['git commit', 'git push', 'git add', 'git merge', 'git rebase'],
        GitHub: ['gh'],
        'Fetched from the web': ['curl', 'wget'],
        'Ran a script': ['python', 'python3', 'node', 'bash', 'sh'],
        'Changed files': ['mkdir', 'cp', 'mv', 'rm', 'touch', 'chmod', 'tar', 'zip', 'unzip'],
    }).flatMap(([plain, commands]) => commands.map((command): [string, string] => [command, plain])),
)

// Every `gh` command is GitHub's, whatever follows.
const plainName = (command: string) => PLAIN.get(command.startsWith('gh ') ? 'gh' : command)

export const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export const kindWord = (kind: PacketKind) => KINDS[kind] ?? 'other'

/** `581 B`, `17 KB`, `1.3 MB`, in thousands. */
export const formatSize = (bytes: number) => {
    if (bytes < 1000) return `${bytes} B`
    const thousands = Math.round(bytes / 1000)
    return thousands < 1000 ? `${thousands} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`
}

const agentName = (key: AgentKey | 'owner') =>
    key === 'owner' ? 'You' : (AGENTS.find((agent) => agent.key === key)?.name.split(' ')[0] ?? key)

/** One read can take in several skills; their ids are then joined by ", ". */
export const skillNames = (ids: string) => ids.split(', ').map(skillName)

export const packetLabel = ({ kind, name, with: other, direction }: IAgentPacket): IPacketLabel => {
    if (other) {
        const who = other === 'owner' ? 'you' : agentName(other)
        return { main: `${capital(kindWord(kind))} ${direction === 'in' ? 'from' : 'to'} ${who}` }
    }
    if (!name) return { main: NAMELESS[kind] ?? 'Name not saved' }
    if (kind === 'skill') {
        const [first, ...others] = skillNames(name)
        return { main: others.length ? `${first} and ${others.length} more` : first, kind: kindWord(kind) }
    }
    const plain = kind === 'command' ? plainName(name) : undefined
    if (plain) return { main: plain, kind: `${kindWord(kind)}, ${name}` }
    const slash = name.lastIndexOf('/')
    if ((kind === 'file' || kind === 'change') && slash >= 0) {
        return { main: name.slice(slash + 1), folder: name.slice(0, slash), kind: kindWord(kind) }
    }
    return { main: name, kind: kindWord(kind) }
}

/** Where a received packet came from, or where a sent one went. */
export const packetSource = ({ kind, name, with: other }: IAgentPacket) => {
    if (other) return agentName(other)
    if (name === OUTSIDE) return 'A file outside the project'
    return PLACES[kind] ?? 'Not known'
}

const FIELDS = ['at', 'direction', 'kind', 'name', 'with', 'size', 'tokens'] as const

const isSame = (a: IAgentPacket, b: IAgentPacket) => FIELDS.every((field) => a[field] === b[field])

const oldestFirstAt = (packets: IAgentPacket[]) =>
    packets.reduce((oldest, { at }) => (at < oldest ? at : oldest), packets[0].at)

/**
 * Whether the script took a packet back. One missing from a document may also
 * only be past the newest it keeps, which is the case for the oldest ones.
 */
const isTakenBack = (packet: IAgentPacket, document: IAgentPackets) =>
    !isCut(document) || (document.packets.length > 0 && packet.at > oldestFirstAt(document.packets))

/**
 * The rows brought up to date: new ones are added, changed ones are replaced in
 * their place, and those taken back go. The same array if nothing differs.
 */
export const addRows = (known: IPacketRow[], documents: IAgentPackets[]): IPacketRow[] => {
    const saved = new Map(
        documents.flatMap(({ id, packets }) =>
            packets.map((packet) => [`${id}:${packet.id}`, { key: `${id}:${packet.id}`, jobId: id, packet }]),
        ),
    )
    let isChanged = false
    const rows = known.flatMap((row) => {
        const newer = saved.get(row.key)
        saved.delete(row.key)
        if (newer) {
            if (isSame(row.packet, newer.packet)) return [row]
            isChanged = true
            return [newer]
        }
        const document = documents.find(({ id }) => id === row.jobId)
        if (!document || !isTakenBack(row.packet, document)) return [row]
        isChanged = true
        return []
    })
    return isChanged || saved.size ? [...rows, ...saved.values()] : known
}

export const newestFirst = (rows: IPacketRow[]) => [...rows].sort((a, b) => b.packet.at.localeCompare(a.packet.at))

export const oldestFirst = (rows: IPacketRow[]) => [...rows].sort((a, b) => a.packet.at.localeCompare(b.packet.at))

export const sumPacketTotals = (documents: IAgentPackets[]) => {
    const sum = (figure: (totals: IAgentPackets['totals']) => number) =>
        documents.reduce((total, { totals }) => total + figure(totals), 0)

    return {
        in: { count: sum((totals) => totals.in.count), size: sum((totals) => totals.in.size) },
        out: { count: sum((totals) => totals.out.count), size: sum((totals) => totals.out.size) },
        filesRead: sum((totals) => totals.filesRead),
        filesChanged: sum((totals) => totals.filesChanged),
        skills: [...new Set(documents.flatMap(({ totals }) => totals.skills))],
    }
}

export const filesNote = ({ filesRead, filesChanged }: { filesRead: number; filesChanged: number }) =>
    `${filesRead} ${filesRead === 1 ? 'file' : 'files'} read, ${filesChanged} changed.`

/** Whether a job has had more packets than its document holds. */
export const isCut = ({ totals, packets }: IAgentPackets) => totals.in.count + totals.out.count > packets.length

/** What took the most tokens: received only, joined by kind and name. */
export const topPackets = (packets: IAgentPacket[]): ITopPacket[] => {
    const joined = new Map<string, ITopPacket>()
    packets.forEach((packet) => {
        if (packet.direction !== 'in' || !packet.tokens) return
        const { main } = packetLabel(packet)
        // Commands are joined by what they were for, so `cat` and `sed` are one.
        const name =
            packet.kind === 'command'
                ? main
                : packet.kind === 'skill' && packet.name
                  ? skillNames(packet.name).join(', ')
                  : packet.name || main
        const key = `${packet.kind}:${packet.with ?? name}`
        const entry = joined.get(key) ?? {
            key,
            main,
            name,
            kind: kindWord(packet.kind),
            tokens: 0,
            times: 0,
        }
        joined.set(key, { ...entry, tokens: entry.tokens + packet.tokens, times: entry.times + 1 })
    })
    return [...joined.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 5)
}

const LIVE_MS = 2 * 60 * 1000

/** The script writes at least once a minute while a job runs. */
export const isLive = (updatedAt: string, now: Date) => now.getTime() - new Date(updatedAt).getTime() < LIVE_MS
