import { afterEach, beforeEach, describe, expect, it } from '@jest/globals'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { brotliCompressSync } from 'node:zlib'

const SCRIPT = path.resolve('public/connect.mjs')
const CODE = '0123456789abcdef0123456789abcdef'
const KEY = 'test-api-key-123'
const PLUGIN = 'skills/jayarathnatechsolutions'

interface IWrite {
    update: { name: string; fields: Record<string, unknown> }
    updateTransforms: { fieldPath: string }[]
    delete: string
}

const file = (name: string, text: string) => ({ path: name, data: Buffer.from(text).toString('base64') })
const goodFiles = () => [
    file(`${PLUGIN}/.claude-plugin/plugin.json`, '{}'),
    file(`${PLUGIN}/hooks/limits.js`, "const SCRIPT = '{{TEAM}}/scripts/agent-usage.mjs'\nconst BIN = '{{NODE_BIN}}'\n"),
    file(`${PLUGIN}/agents/reviewer.md`, 'Run `node {{TEAM}}/scripts/agent-review.mjs post`\n'),
    file('skills/team/SKILL.md', 'team'),
    file('jayarathnatech-team/scripts/agent-usage.mjs', '// usage'),
]

let server: Server
let base = ''
let root = ''
let config = ''
let files = goodFiles()
let version = 'v1'
let isHashWrong = false
let isRegistered = false
let commits: { writes: IWrite[] }[] = []
let signUps = 0
let tokenRefusal: [number, unknown] | undefined
let computerRefusal: [number, unknown] | undefined

const answer = (url: string, method: string, body: string): [number, unknown] => {
    const bundle = brotliCompressSync(JSON.stringify({ version, files }))
    if (url.startsWith('/identity/')) signUps++
    if (url.startsWith('/token/') && tokenRefusal) return tokenRefusal
    if (url.includes('/agentComputers/uid1') && computerRefusal) return computerRefusal
    if (url.startsWith('/identity/')) return [200, { idToken: 'SECRET-ID', refreshToken: 'SECRET-REFRESH', localId: 'uid1' }]
    if (url.startsWith('/token/')) return [200, { id_token: 'SECRET-ID', refresh_token: 'SECRET-REFRESH', user_id: 'uid1' }]
    if (url.endsWith('documents:commit')) {
        const commit = JSON.parse(body)
        commits.push(commit)
        isRegistered = true
        return [200, {}]
    }
    if (url.includes('/agentConnectCodes/')) return [403, { error: { message: 'PERMISSION_DENIED' } }]
    if (url.includes('/agentComputers/uid1')) return isRegistered ? [200, { fields: {} }] : [404, {}]
    if (url.endsWith('/agentBundle/current')) {
        const sha256 = isHashWrong ? '0'.repeat(64) : createHash('sha256').update(bundle).digest('hex')
        return [200, { fields: { version: { stringValue: version }, parts: { integerValue: '1' }, sha256: { stringValue: sha256 } } }]
    }
    if (url.endsWith(`/agentBundle/${version}-0`)) return [200, { fields: { data: { bytesValue: bundle.toString('base64') } } }]
    return [404, { method }]
}

const run = (args: string[], env: Record<string, string> = {}, script = SCRIPT) =>
    new Promise<{ code: number | null; output: string }>((resolve) => {
        const child = spawn(process.execPath, [script, ...args], {
            env: {
                PATH: path.dirname(process.execPath),
                HOME: root,
                USERPROFILE: root,
                CLAUDE_CONFIG_DIR: config,
                JT_IDENTITY_URL: `${base}/identity`,
                JT_TOKEN_URL: `${base}/token`,
                JT_FIRESTORE_URL: `${base}/firestore`,
                ...env,
            },
        })
        let output = ''
        child.stdout.on('data', (chunk) => (output += chunk))
        child.stderr.on('data', (chunk) => (output += chunk))
        child.on('close', (code) => resolve({ code, output }))
    })

const install = () => run([CODE, KEY, 'My laptop'])
const inConfig = (...parts: string[]) => path.join(config, ...parts)
const readText = (name: string) => readFileSync(inConfig(name), 'utf8')
const readSettings = () => JSON.parse(readText('settings.json'))
const commandsIn = (settings: { hooks: Record<string, { hooks: { command: string }[] }[]> }) =>
    Object.values(settings.hooks).flatMap((groups) => groups.flatMap((group) => group.hooks.map((hook) => hook.command)))
const ownSettings = {
    model: 'opus',
    hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] },
    enabledPlugins: { 'other@x': true },
}

beforeEach(async () => {
    files = goodFiles()
    version = 'v1'
    isHashWrong = false
    isRegistered = false
    commits = []
    signUps = 0
    tokenRefusal = undefined
    computerRefusal = undefined
    root = mkdtempSync(path.join(tmpdir(), 'jt-connect-'))
    config = path.join(root, 'my config')
    mkdirSync(config)
    server = createServer((request, response) => {
        let body = ''
        request.on('data', (chunk) => (body += chunk))
        request.on('end', () => {
            const [status, data] = answer(request.url!, request.method!, body)
            response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data))
        })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

afterEach(() => {
    server.close()
    rmSync(root, { recursive: true, force: true })
})

describe('connect.mjs', () => {
    it('installs the team, fills the paths and keeps what was already in settings', async () => {
        writeFileSync(inConfig('settings.json'), JSON.stringify(ownSettings))

        const { code, output } = await install()

        const team = inConfig('jayarathnatech-team').replaceAll('\\', '/')
        const settings = readSettings()
        expect(code).toBe(0)
        expect(output).toContain('type /team')
        expect(output).not.toMatch(/SECRET/)
        expect(readText(`${PLUGIN}/hooks/limits.js`)).toContain(`'${team}/scripts/agent-usage.mjs'`)
        expect(readText(`${PLUGIN}/agents/reviewer.md`)).toContain(`node "${team}/scripts/agent-review.mjs" post`)
        expect(settings.model).toBe('opus')
        expect(settings.enabledPlugins).toEqual({ 'other@x': true, 'jayarathnatechsolutions@skills-dir': true })
        expect(commandsIn(settings)).toContain('echo mine')
        expect(commandsIn(settings)).toHaveLength(9)
        expect(commandsIn(settings).filter((command) => command.includes(`'${team}/scripts/agent-`))).toHaveLength(8)
        expect(settings.hooks.SubagentStart[1].hooks[0].timeout).toBe(16)
        expect(JSON.parse(readText('jayarathnatech-team/computer.json'))).toEqual({
            apiKey: KEY, project: 'jayarathnatech-solutions', uid: 'uid1', refreshToken: 'SECRET-REFRESH', version: 'v1',
        })
        expect(statSync(inConfig('jayarathnatech-team/computer.json')).mode & 0o777).toBe(0o600)
        expect(existsSync(inConfig('jayarathnatech-team/connect.mjs'))).toBe(true)
        expect(readdirSync(config).filter((name) => name.startsWith('settings.json.'))).toHaveLength(1)
    })

    it('registers the computer and uses up the code in one commit, with server times', async () => {
        await install()

        const [create, remove] = commits[0].writes
        expect(create.update.name).toMatch(/agentComputers\/uid1$/)
        expect(create.update.fields.name).toEqual({ stringValue: 'My laptop' })
        expect(create.updateTransforms.map((transform: { fieldPath: string }) => transform.fieldPath)).toEqual(['connectedAt', 'lastSeenAt'])
        expect(remove.delete).toMatch(new RegExp(`agentConnectCodes/${CODE}$`))
    })

    it('adds nothing twice on a second run and keeps the skills switched off', async () => {
        await install()
        writeFileSync(inConfig(PLUGIN, 'agent-skills-off.json'), '["x"]')
        const before = readText('settings.json')

        const { code } = await install()

        expect(code).toBe(0)
        expect(readText('settings.json')).toBe(before)
        expect(commits.filter((commit) => commit.writes.length === 2)).toHaveLength(1)
        expect(readText(`${PLUGIN}/agent-skills-off.json`)).toBe('["x"]')
    })

    it('update downloads a newer version and drops files it no longer has', async () => {
        await install()
        version = 'v2'
        files = goodFiles().filter((entry) => entry.path !== 'skills/team/SKILL.md')

        const { code } = await run(['update'])

        expect(code).toBe(0)
        expect(existsSync(inConfig('skills/team/SKILL.md'))).toBe(false)
        expect(JSON.parse(readText('jayarathnatech-team/computer.json')).version).toBe('v2')
    })

    it.each([
        'jayarathnatech-team/../../evil',
        '/etc/evil',
        'skills/other/SKILL.md',
        'skills/team\\evil',
        'jayarathnatech-team/computer.json',
    ])('writes no file when the bundle holds the path %s', async (bad) => {
        files = [...goodFiles(), file(bad, 'evil')]

        const { code, output } = await install()

        expect(code).toBe(1)
        expect(output).toContain('unsafe path')
        expect(existsSync(inConfig('skills'))).toBe(false)
        expect(existsSync(inConfig('settings.json'))).toBe(false)
    })

    it('writes no file when the hash is wrong', async () => {
        isHashWrong = true

        const { code, output } = await install()

        expect(code).toBe(1)
        expect(output).toContain('damaged')
        expect(existsSync(inConfig('skills'))).toBe(false)
    })

    it('changes nothing when settings.json is not valid JSON', async () => {
        writeFileSync(inConfig('settings.json'), '{ nope')

        const { code, output } = await install()

        expect(code).toBe(1)
        expect(output).toContain('not valid JSON')
        expect(readdirSync(config)).toEqual(['settings.json'])
        expect(commits).toEqual([])
    })

    it('leaves a team folder it did not make alone', async () => {
        mkdirSync(inConfig('skills/team'), { recursive: true })

        const { code } = await install()

        expect(code).toBe(1)
        expect(commits).toEqual([])
    })

    it('refuses to send the sign-in to an address that is not this computer', async () => {
        const { code } = await run([CODE, KEY, 'My laptop'], { JT_IDENTITY_URL: 'https://example.com' })

        expect(code).toBe(1)
    })

    it('asks for the name before signing up', async () => {
        const { code, output } = await run([CODE, KEY])

        expect(code).toBe(1)
        expect(output).toContain('name is missing')
        expect(signUps).toBe(0)
        expect(commits).toEqual([])
    })

    it('leaves no placeholder after the installed copy updates itself', async () => {
        const installer = file('jayarathnatech-team/connect.mjs', readFileSync(SCRIPT, 'utf8'))
        files = [...goodFiles(), installer]
        await install()
        version = 'v2'

        const { code } = await run(['update'], {}, inConfig('jayarathnatech-team/connect.mjs'))

        const installed = readdirSync(config, { recursive: true, encoding: 'utf8' })
            .filter((name) => statSync(inConfig(name)).isFile())
        expect(code).toBe(0)
        expect(installed.filter((name) => /\{\{(TEAM|NODE_BIN)\}\}/.test(readText(name)))).toEqual([])
        expect(readText('jayarathnatech-team/connect.mjs')).toBe(readFileSync(SCRIPT, 'utf8'))
    })

    it.each([
        ['token', 429, 'TOO_MANY_ATTEMPTS_TRY_LATER'],
        ['token', 500, 'INTERNAL'],
        ['token', 400, 'API key not valid.'],
        ['computer', 429, 'RESOURCE_EXHAUSTED'],
        ['computer', 500, 'INTERNAL'],
    ])('does not register again when the %s check answers %i %s', async (which, status, message) => {
        await install()
        const before = readText('jayarathnatech-team/computer.json')
        const refusal: [number, unknown] = [status, { error: { message } }]
        if (which === 'token') tokenRefusal = refusal
        else computerRefusal = refusal

        const { code, output } = await install()

        expect(code).toBe(1)
        expect(output).toContain('Nothing was changed')
        expect(signUps).toBe(1)
        expect(readText('jayarathnatech-team/computer.json')).toBe(before)
    })

    it.each([
        ['token', 400, 'TOKEN_EXPIRED'],
        ['token', 400, 'INVALID_REFRESH_TOKEN'],
        ['computer', 403, 'PERMISSION_DENIED'],
        ['computer', 404, 'NOT_FOUND'],
    ])('registers again when the %s check answers %i %s', async (which, status, message) => {
        await install()
        const refusal: [number, unknown] = [status, { error: { message } }]
        if (which === 'token') tokenRefusal = refusal
        else computerRefusal = refusal

        await install()

        expect(signUps).toBe(2)
    })

    it('replaces computer.json by renaming a finished file over it', async () => {
        await install()
        const before = statSync(inConfig('jayarathnatech-team/computer.json')).ino

        await run(['update'])

        expect(statSync(inConfig('jayarathnatech-team/computer.json')).ino).not.toBe(before)
        expect(readdirSync(inConfig('jayarathnatech-team')).filter((name) => name.endsWith('.tmp'))).toEqual([])
    })

    it('check says what works and what is missing', async () => {
        await install()

        const { output } = await run(['check'])

        expect(output).toContain('OK       Sign-in')
        expect(output).toContain('MISSING  GitHub')
        expect(output).toContain('Claude in Chrome')
    })

    it('remove takes out only what was added', async () => {
        writeFileSync(inConfig('settings.json'), JSON.stringify(ownSettings))
        await install()

        const { code } = await run(['remove'])

        expect(code).toBe(0)
        expect(readSettings()).toEqual(ownSettings)
        expect(existsSync(inConfig('jayarathnatech-team'))).toBe(false)
        expect(existsSync(inConfig(PLUGIN))).toBe(false)
        expect(existsSync(inConfig('skills/team'))).toBe(false)
    })
})
