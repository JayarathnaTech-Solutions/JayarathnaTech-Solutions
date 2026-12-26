// What the hooks of one session tell each other and its watcher: which of our
// agents run, whether Ashen is working, and which process is watching. Kept in
// the system's temp folder, one file each, as the hooks are separate processes.
const { linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs')
const path = require('node:path')

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/
// A watcher beats every 5 to 10 s. A killed one must not block the next.
const DEAD_AFTER_MS = 90_000
const RUNNING = 'running-'

const isRunningProcess = (pid) => {
    try {
        process.kill(pid, 0)
        return true
    } catch {
        return false
    }
}

const openSession = (root, sessionId, { pid = process.pid, now = Date.now, isAlive = isRunningProcess } = {}) => {
    if (!SAFE_ID.test(sessionId ?? '')) return null
    const folder = path.join(root, sessionId)
    mkdirSync(folder, { recursive: true, mode: 0o700 })

    const fileOf = (name) => path.join(folder, `${name}.json`)
    const read = (name) => {
        try {
            return JSON.parse(readFileSync(fileOf(name), 'utf8'))
        } catch {
            return null
        }
    }
    const draft = (value) => {
        const file = path.join(folder, `${pid}.tmp`)
        writeFileSync(file, JSON.stringify(value))
        return file
    }
    // Renamed into place, so nobody reads half a file.
    const write = (name, value) => renameSync(draft(value), fileOf(name))
    const remove = (name) => rmSync(fileOf(name), { force: true })

    // A link fails if the lock is there, and never shows it half written.
    const createLock = () => {
        const file = draft({ pid, beatAt: now() })
        try {
            linkSync(file, fileOf('lock'))
            return true
        } catch {
            return false
        } finally {
            rmSync(file, { force: true })
        }
    }

    return {
        startAgent: (id, info) => {
            if (SAFE_ID.test(id)) write(RUNNING + id, info)
        },
        stopAgent: (id) => {
            if (SAFE_ID.test(id)) remove(RUNNING + id)
        },
        agent: (id) => (SAFE_ID.test(id) ? read(RUNNING + id) : null),
        runningAgents: () =>
            readdirSync(folder)
                .filter((file) => file.startsWith(RUNNING) && file.endsWith('.json'))
                .map((file) => file.slice(RUNNING.length, -'.json'.length))
                .map((id) => [id, read(RUNNING + id)])
                .filter(([, info]) => info),
        ceo: () => read('ceo'),
        setCeo: (ceo) => write('ceo', ceo),
        takeLock: () => {
            if (createLock()) return true
            const holder = read('lock')
            if (holder && isAlive(holder.pid) && now() - holder.beatAt < DEAD_AFTER_MS) return false
            remove('lock')
            return createLock()
        },
        /** False once another watcher has taken over. */
        beat: () => {
            if (read('lock')?.pid !== pid) return false
            write('lock', { pid, beatAt: now() })
            return true
        },
        releaseLock: () => {
            if (read('lock')?.pid === pid) remove('lock')
        },
    }
}

module.exports = { openSession }
