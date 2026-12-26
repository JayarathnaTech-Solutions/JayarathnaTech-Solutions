// Saves what the AI agents did, for the owner's Dashboard. Run by Claude Code
// hooks on the owner's computer, so it must never block or break a session:
// it prints nothing, always exits 0 and stops by itself. A hook that starts
// work leaves the session's watcher running, a process of its own, as closing
// the session ends the hook's.
//
//   node scripts/agent-usage.mjs hook                     (hook JSON on stdin)
//   node scripts/agent-usage.mjs watch <session> <transcript>   (started by the hook)
//   node scripts/agent-usage.mjs limits <5h%> <weekly%> [5h reset ISO] [weekly reset ISO]
//   node scripts/agent-usage.mjs backfill [--save]        (run by hand; lists past jobs)
//   --dry-run on any of them prints what would be written and sends nothing.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import { text } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import jobs from './agentUsage/jobs.cjs'
import live from './agentUsage/live.cjs'
import parse from './agentUsage/parse.cjs'
import sessionState from './agentUsage/state.cjs'
import store from './agentUsage/store.cjs'
import watcher from './agentUsage/watch.cjs'

const PROJECT = 'jayarathnatech-solutions'
// Off, nothing is written to `agentPackets` and the figures go on as before.
const SAVES_PACKETS = true
const ROOT = fileURLToPath(new URL('..', import.meta.url))

const args = process.argv.slice(2)
const isDryRun = args.includes('--dry-run')
const [command, ...rest] = args.filter((arg) => !arg.startsWith('--'))
// Only a backfill is run by someone waiting to read it.
const isByHand = command === 'backfill'

const giveUp = setTimeout(() => process.exit(0), isByHand ? 10 * 60_000 : 20_000).unref()
process.on('uncaughtException', () => process.exit(0))
if (!isByHand && !isDryRun) {
    process.stdout.write = () => true
    process.stderr.write = () => true
}

// firebase-tools is already signed in on this computer. Its token stays inside it.
const connect = async () => {
    const require = createRequire(import.meta.url)
    const lib = path.join(ROOT, 'node_modules/firebase-tools/lib')
    const auth = require(path.join(lib, 'auth'))
    const { requireAuth } = require(path.join(lib, 'requireAuth'))
    const { Client } = require(path.join(lib, 'apiv2'))

    const options = { project: PROJECT }
    auth.setActiveAccount(options, auth.selectAccount(undefined, ROOT))
    await requireAuth(options)
    const client = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1', auth: true })
    return store.createStore(client, PROJECT)
}

let database
const save = async (writes) => {
    if (!writes.length) return
    if (isDryRun) {
        for (const write of writes) process.stdout.write(`${JSON.stringify(write)}\n`)
        return
    }
    database ??= await connect()
    for (const write of writes) await database.write(write.path, write.data)
}

const savePackets = SAVES_PACKETS ? (write) => save([write]) : undefined

// A dry run keeps its own state, so it never disturbs a real watcher.
const STATE = path.join(tmpdir(), `jayarathnatech-agent-usage${isDryRun ? '-dry-run' : ''}`)

const startWatcher = ({ session_id: sessionId, transcript_path: transcript }) =>
    spawn(process.execPath, [fileURLToPath(import.meta.url), 'watch', sessionId, transcript], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
    }).unref()

const follow = async (state, sessionId, transcript) => {
    clearTimeout(giveUp)
    // The watcher ends itself when the work does; this is in case a pass hangs.
    const hung = setTimeout(() => process.exit(0), 10 * 60_000).unref()
    const waitForNext = (milliseconds) => {
        hung.refresh()
        return wait(milliseconds)
    }
    const update = async (target, data) => {
        database ??= await connect()
        await database.update(target, data)
    }
    const replace = async (target, data) => {
        database ??= await connect()
        await database.write(target, data)
    }
    await watcher.watch({
        state,
        sessionId,
        transcript,
        wait: waitForNext,
        update,
        saveFinished: live.createJobSaver({ save, savePackets }),
        savePackets: SAVES_PACKETS ? replace : undefined,
    })
}

const sum = (byDay) => Object.values(byDay).reduce((total, value) => total + value, 0)

const commands = {
    hook: async () => {
        const input = JSON.parse(await text(process.stdin))
        const state = sessionState.openSession(STATE, input.session_id)
        const shouldWatch = await live.handleHook(input, { state, wait, save, savePackets })
        if (shouldWatch && !isDryRun) startWatcher(input)
    },
    watch: async () => {
        const [sessionId, transcript] = rest
        const state = sessionState.openSession(STATE, sessionId)
        if (state && transcript && !isDryRun) await follow(state, sessionId, transcript)
    },
    limits: async () => {
        const limits = parse.parseLimits(...rest)
        await save(limits ? [{ path: 'agentLimits/latest', data: { ...limits, savedAt: new Date() } }] : [])
    },
    backfill: async () => {
        const config = process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude')
        const writes = await jobs.findPastJobs(path.join(config, 'projects'))
        for (const { path: target, data, packets } of writes) {
            const minutes = (data.activeSeconds / 60).toFixed(1)
            process.stdout.write(
                `${data.agent} | ${data.title} | ${sum(data.tokensByDay)} tokens | ${sum(data.cacheByDay)} cache | ${minutes} min | ${data.status} | ${packets.data.packets.length} packets | ${target}\n`,
            )
        }
        process.stdout.write(`${writes.length} jobs found\n`)
        if (isDryRun || args.includes('--save')) {
            await save(writes.map(({ path: target, data }) => ({ path: target, data })))
            for (const { packets } of writes) await savePackets?.(packets)
        }
        if (args.includes('--save') && !isDryRun) process.stdout.write('Saved\n')
    },
}

try {
    await commands[command]?.()
} catch (error) {
    // Silent for hooks (stderr is shut above); a person running backfill is told.
    process.stderr.write(`agent-usage: ${error.message}\n`)
}
process.stdout.write('', () => process.exit(0))
// The line above never calls back once output is shut.
if (!isByHand && !isDryRun) process.exit(0)
