// Gets the AI agents' pull requests reviewed.
//
//   node scripts/agent-review.mjs hook     (hook JSON on stdin)
//   node scripts/agent-review.mjs post <pr> <review.json> [--repo owner/name]
//
// As a PostToolUse (Bash) or SessionStart hook it must never block or fail a
// session: it always exits 0, shows no errors and stops by itself.
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import { setTimeout as wait } from 'node:timers/promises'
import hook from './agentReview/hook.cjs'
import poster from './agentReview/post.cjs'

const [command, ...args] = process.argv.slice(2)
const isHook = command !== 'post'

if (isHook) {
    setTimeout(() => process.exit(0), 8500).unref()
    process.on('uncaughtException', () => process.exit(0))
}

// No shell: every value stays one argument.
const run = (program, programArgs, { input = '' } = {}) =>
    new Promise((resolve, reject) => {
        const options = {
            encoding: 'utf8',
            timeout: isHook ? 6000 : 30_000,
            maxBuffer: 64 * 1024 * 1024,
            env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' },
        }
        const child = execFile(program, programArgs, options, (error, stdout, stderr) =>
            error ? reject(new Error(stderr.trim().split('\n')[0] || `${program} did not answer`)) : resolve(stdout),
        )
        child.stdin.on('error', () => {})
        child.stdin.end(input)
    })

if (command === 'hook') {
    const output = await hook.answerHook(await text(process.stdin), { run }).catch(() => '')
    process.stdout.write(output, () => process.exit(0))
} else if (command === 'post') {
    const deps = { run, wait, now: Date.now, cwd: process.cwd(), readFile: (file) => readFile(file, 'utf8') }
    const { ok, message } = await poster.post(args, deps)
    const stream = ok ? process.stdout : process.stderr
    process.exitCode = ok ? 0 : 1
    stream.write(`${message}\n`)
}
