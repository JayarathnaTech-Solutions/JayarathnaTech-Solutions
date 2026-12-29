// Gives an AI agent the skills the owner has switched on. Run on the owner's
// computer or a connected one, by a Claude Code SubagentStart hook or by hand, so it must never
// block or break a session: it always exits 0 and stops by itself.
//
//   node scripts/agent-skills.mjs hook            (hook JSON on stdin)
//   node scripts/agent-skills.mjs list <agent>    (the same text, as plain text)
//   node scripts/agent-skills.mjs list <agent> <group>    (what each skill in a group is for)
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { text } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import connection from './agentConnect/client.cjs'
import skills from './agentSkills/answer.cjs'
import reader from './agentSkills/reader.cjs'

const PROJECT = 'jayarathnatech-solutions'
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONFIG = process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude')

setTimeout(() => process.exit(0), 15_000).unref()
process.on('uncaughtException', () => process.exit(0))

// A library's warning on stdout would break the hook's JSON.
const print = process.stdout.write.bind(process.stdout)
process.stdout.write = () => true
process.stderr.write = () => true

const readOff = async () => {
    const { client } = await connection.connect({ root: ROOT, project: PROJECT })
    return reader.createReader(client, PROJECT).readOff()
}

let output = ''
try {
    const args = process.argv.slice(2)
    const catalogue = JSON.parse(readFileSync(path.join(ROOT, 'src/content/agentSkills.json'), 'utf8'))
    const stdin = args[0] === 'hook' ? await text(process.stdin) : ''
    const folder = path.join(CONFIG, 'skills', 'jayarathnatechsolutions')
    output = await skills.answer(args, stdin, { catalogue, folder, readOff, wait, cwd: process.cwd() })
} catch {
    // Nothing to say is better than stopping an agent.
}
print(output, () => process.exit(0))
