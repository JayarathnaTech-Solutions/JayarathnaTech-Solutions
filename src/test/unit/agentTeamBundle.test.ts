// The publisher runs in Node, so its test reads and writes real files.
/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib'
import { buildBundle, bundleVersion, PART_BYTES } from '../../../scripts/agentTeam/bundle.cjs'

const TEAM = '/home/someone/Agency-Site'

// Put together at run time, so the repository never holds anything shaped like a key.
const GOOGLE_KEY = 'AIza' + 'a1B2c'.repeat(7)
const PRIVATE_KEY = `-----BEGIN ${'PRIVATE'} KEY-----\n${'MIIEvQIBADANBgkq'.repeat(4)}\n-----END ${'PRIVATE'} KEY-----`

let root: string

const put = (file: string, content: string | Uint8Array) => {
    const target = path.join(root, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
}

const folders = () => ({ pluginDir: path.join(root, 'plugin'), teamDir: path.join(root, 'team'), repoDir: path.join(root, 'repo') })

const build = () => buildBundle(folders())

const filesOf = (compressed: Buffer): Record<string, string> =>
    Object.fromEntries(
        JSON.parse(brotliDecompressSync(compressed).toString()).files.map((file: { path: string; data: string }) => [
            file.path,
            Buffer.from(file.data, 'base64').toString(),
        ]),
    )

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'agent-team-'))
    put(
        'plugin/hooks/hooks.json',
        `{"command":"PATH=$HOME/.nvm/versions/node/v26.5.0/bin node ${TEAM}/scripts/agent-usage.mjs hook"}`,
    )
    put('plugin/library/someone/skill/SKILL.md', `See ${TEAM}/scripts/agent-usage.mjs`)
    put('team/SKILL.md', 'The team')
    for (const script of ['agent-usage.mjs', 'agent-skills.mjs', 'agent-review.mjs']) put(`repo/scripts/${script}`, '// script')
    for (const folder of ['agentUsage', 'agentSkills', 'agentReview', 'agentConnect']) put(`repo/scripts/${folder}/a.cjs`, '// part')
    put('repo/src/content/agentSkills.json', '[]')
    put('repo/public/connect.mjs', '// connect')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('buildBundle', () => {
    it('lays the files out as a connected computer keeps them', () => {
        const bundle = build()

        expect(Object.keys(filesOf(bundle.compressed))).toEqual([
            'jayarathnatech-team/connect.mjs',
            'jayarathnatech-team/scripts/agent-review.mjs',
            'jayarathnatech-team/scripts/agent-skills.mjs',
            'jayarathnatech-team/scripts/agent-usage.mjs',
            'jayarathnatech-team/scripts/agentConnect/a.cjs',
            'jayarathnatech-team/scripts/agentReview/a.cjs',
            'jayarathnatech-team/scripts/agentSkills/a.cjs',
            'jayarathnatech-team/scripts/agentUsage/a.cjs',
            'jayarathnatech-team/src/content/agentSkills.json',
            'skills/jayarathnatechsolutions/hooks/hooks.json',
            'skills/jayarathnatechsolutions/library/someone/skill/SKILL.md',
            'skills/team/SKILL.md',
        ])
    })

    it('puts placeholders for the paths of this computer, except in the library', () => {
        const files = filesOf(build().compressed)

        expect(files['skills/jayarathnatechsolutions/hooks/hooks.json']).toBe(
            '{"command":"PATH={{NODE_BIN}} node {{TEAM}}/scripts/agent-usage.mjs hook"}',
        )
        expect(files['skills/jayarathnatechsolutions/library/someone/skill/SKILL.md']).toBe(`See ${TEAM}/scripts/agent-usage.mjs`)
    })

    it('leaves out environment files, credentials, the switched-off list and tests', () => {
        const before = build()
        put('plugin/.env', 'A=1')
        put('plugin/agent-skills-off.json', '[]')
        put('plugin/hooks/limits.test.ts', 'test')
        put('plugin/library/someone/skill/.env.local', 'A=1')
        put('team/.credentials.json', '{}')
        put('repo/scripts/agentUsage/__tests__/a.cjs', 'test')

        const after = build()

        expect(after.version).toBe(before.version)
    })

    it('leaves out the files each computer writes for itself, and their drafts', () => {
        const before = build()
        const draft = '0f8fad5b-d9cb-469f-a165-70867728950e'
        put(`plugin/agent-skills-off.json.${draft}`, '{"off":[]}')
        for (const name of ['agent-skills-index-tharindu.md', 'agent-skills-index-tharindu-laravel.md']) {
            put(`plugin/${name}`, `${TEAM}/scripts`)
            put(`plugin/${name}.${draft}`, 'half')
        }

        const after = build()

        expect(after.version).toBe(before.version)
    })

    it('gives a different version when the content changes', () => {
        const before = build()
        put('team/SKILL.md', 'The team, changed')

        const after = build()

        expect(after.version).not.toBe(before.version)
        expect(after.version).toHaveLength(40)
    })

    it('splits a big bundle into parts that join back to the whole', () => {
        let seed = 1
        const noise = Uint8Array.from({ length: PART_BYTES + 100_000 }, () => (seed = (seed * 48271) % 2147483647) >> 7)
        put('plugin/library/someone/skill/noise.bin', noise)

        const bundle = build()

        expect(bundle.parts).toHaveLength(2)
        expect(Buffer.concat(bundle.parts).equals(bundle.compressed)).toBe(true)
    })

    it.each(['agentConnect', 'agentUsage'])('stops when scripts/%s is missing', (folder) => {
        rmSync(path.join(root, 'repo/scripts', folder), { recursive: true })

        expect(build).toThrow(`scripts/${folder}`)
    })

    it.each([
        ['a Google API key', `const key = '${GOOGLE_KEY}'`],
        ['a private key', PRIVATE_KEY],
        ['a written-out password', `{ "password": "${'hunter2' + 'hunter2'}" }`],
        ['a token in a setting', `REFRESH_TOKEN=${'x9'.repeat(12)}`],
    ])('stops on %s, naming the file and not the value', (_, content) => {
        put('plugin/reference/notes.md', content)

        expect(build).toThrow('skills/jayarathnatechsolutions/reference/notes.md')
        expect(build).not.toThrow(new RegExp(`hunter2|AIza|MIIE|x9x9`))
    })

    // Made up, and put together at run time.
    const MADE_UP = 'Kp7' + 'vQ2mz9'

    it.each([
        `Password: ${MADE_UP}`,
        `password = ${MADE_UP}`,
        `- **Password:** ${MADE_UP} (admin)`,
        `DB_PASSWD: ${'sun' + 'flowers'}`,
        `the password is \`${MADE_UP}\``,
        `token: ${MADE_UP.toLowerCase()}`,
        `The secret: "${MADE_UP}"`,
        `API key: ${MADE_UP}`,
        `private key = \`${MADE_UP}\``,
    ])('stops on a secret written in a note, case %#', (content) => {
        put('plugin/reference/notes.md', content)

        expect(build).toThrow(/reference\/notes\.md: a written-out password or token$/)
    })

    it.each([
        'Never type passwords, card numbers, bank numbers, API keys or one-time codes.',
        'The password is hashed before it is saved.',
        'Secrets: keep them in environment variables.',
        'password: <your password>',
        'token: ${TOKEN}',
        'api key = {{API_KEY}}',
        'password: xxxxxxxx',
        'password = "your password"',
        'secret: example-secret-1',
        'token: string',
        'API key: GEMINI_API_KEY',
        'token = process.env.TOKEN',
        'token: await getToken()',
    ])('lets a note say "%s"', (content) => {
        put('plugin/reference/notes.md', content)

        expect(build).not.toThrow()
    })

    it('compresses at a quality that takes seconds, not minutes', () => {
        const bundle = build()

        const json = brotliDecompressSync(bundle.compressed)
        const params = { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: json.length }
        expect(bundle.compressed.equals(brotliCompressSync(json, { params }))).toBe(true)
    })

    it('works out the same version without building the bundle', () => {
        const version = bundleVersion(folders())

        expect(version).toBe(build().version)
    })

    it('accepts code that only reads a secret from somewhere', () => {
        put('repo/scripts/agentConnect/a.cjs', 'const token = await auth.getToken(); const password = process.env.PASSWORD')

        expect(build).not.toThrow()
    })

    it('lets the harmless examples of a skill through', () => {
        put('plugin/library/someone/skill/SKILL.md', `password = "example-password"\n-----BEGIN ${'PRIVATE'} KEY-----\n...`)

        expect(build).not.toThrow()
    })

    it('stops on a real-looking key in the library', () => {
        put('plugin/library/someone/skill/SKILL.md', PRIVATE_KEY)

        expect(build).toThrow('library/someone/skill/SKILL.md: a private key')
    })
})
