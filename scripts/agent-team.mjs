// Gives the team to connected computers. Run by hand on the owner's computer.
//
//   node scripts/agent-team.mjs publish [--dry-run]   (--dry-run connects to nothing)
//   node scripts/agent-team.mjs check                 (reads only)
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bundles from './agentTeam/bundle.cjs'
import checks from './agentTeam/check.cjs'
import publisher from './agentTeam/publish.cjs'
import stores from './agentTeam/store.cjs'

const PROJECT = 'jayarathnatech-solutions'
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONFIG = process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude')

const build = () =>
    bundles.buildBundle({
        pluginDir: path.join(CONFIG, 'skills/jayarathnatechsolutions'),
        teamDir: path.join(CONFIG, 'skills/team'),
        repoDir: ROOT,
    })

// firebase-tools is already signed in on this computer. Its token stays inside it.
const connect = async () => {
    const require = createRequire(path.join(ROOT, 'package.json'))
    const lib = path.dirname(require.resolve('firebase-tools/package.json'))
    const auth = require(path.join(lib, 'lib/auth'))
    const { requireAuth } = require(path.join(lib, 'lib/requireAuth'))
    const { Client } = require(path.join(lib, 'lib/apiv2'))

    const options = { project: PROJECT }
    auth.setActiveAccount(options, auth.selectAccount(undefined, ROOT))
    await requireAuth(options)
    const client = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1', auth: true })
    return stores.createStore(client, PROJECT)
}

const publish = async (isDryRun) => {
    const bundle = build()
    console.log(`${bundle.fileCount} files, ${bundle.size} bytes, ${bundle.compressed.length} compressed, ${bundle.parts.length} part(s)`)
    console.log(`Version ${bundle.version}`)
    if (isDryRun) return console.log('Dry run: nothing was read from or written to Firebase.')

    const { isUnchanged, deleted } = await publisher.publish(bundle, await connect())
    console.log(isUnchanged ? 'This content is already published. Nothing was written.' : `Published. ${deleted} old part(s) deleted.`)
}

const check = async () => {
    const { isReady, lines } = await checks.check({
        nodeVersion: process.versions.node,
        readSettings: () => {
            const file = path.join(CONFIG, 'settings.json')
            return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
        },
        isGhSignedIn: () => spawnSync('gh', ['auth', 'status'], { stdio: 'ignore', timeout: 15_000 }).status === 0,
        publishedVersion: async () => (await connect()).publishedVersion(),
        localVersion: () => build().version,
    })
    console.log(lines.join('\n'))
    if (!isReady) process.exitCode = 1
}

const [command, ...options] = process.argv.slice(2)
try {
    // A mistyped --dry-run must not turn into a real publish.
    if (command === 'publish' && options.every((option) => option === '--dry-run')) await publish(options.length > 0)
    else if (command === 'check' && !options.length) await check()
    else {
        console.log('Usage: node scripts/agent-team.mjs publish [--dry-run] | check')
        process.exitCode = 1
    }
} catch (error) {
    console.error(error.message)
    process.exitCode = 1
}
