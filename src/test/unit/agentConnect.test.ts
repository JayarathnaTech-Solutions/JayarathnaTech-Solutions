import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { connect } from '../../../scripts/agentConnect/client.cjs'
import { accountOf, isSeenDue, limitsWrite, markSeen } from '../../../scripts/agentUsage/limits.cjs'
import { createStore } from '../../../scripts/agentUsage/store.cjs'

const ACCOUNT = '11111111-2222-3333-4444-555555555555'
const ACCOUNT16 = createHash('sha256').update(ACCOUNT).digest('hex').slice(0, 16)
const EMAIL = 'someone@example.com'
const SAVED = { apiKey: 'key-1', project: 'demo', uid: 'uid1', refreshToken: 'refresh-1', version: '1' }

let root: string
beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'agent-connect-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const file = () => path.join(root, 'computer.json')
const saveComputer = (data: unknown = SAVED) =>
    writeFileSync(file(), typeof data === 'string' ? data : JSON.stringify(data), { mode: 0o600 })

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const tokens = (refreshToken = 'refresh-1') => answer(200, { id_token: 'id-1', refresh_token: refreshToken, expires_in: '3600' })

const fakeFetch = (...responses: Response[]) => {
    const fake = jest.fn<typeof fetch>()
    for (const response of responses) fake.mockResolvedValueOnce(response)
    return fake
}

describe('a connected computer’s client', () => {
    it('signs requests with an id token from its refresh token, once', async () => {
        saveComputer()
        const fetch = fakeFetch(tokens(), answer(200, { a: 1 }), answer(200, {}))
        const { client, computer } = await connect({ root, project: 'demo', fetch })

        const got = await client.get('/projects/demo/x')
        await client.patch('/projects/demo/x', { fields: {} }, { queryParams: new URLSearchParams([['m', 'a']]) })

        expect(computer).toEqual({ uid: 'uid1' })
        expect(got).toEqual({ status: 200, body: { a: 1 } })
        expect(fetch).toHaveBeenCalledTimes(3)
        expect(fetch.mock.calls[0][0]).toBe('https://securetoken.googleapis.com/v1/token?key=key-1')
        expect(String(fetch.mock.calls[0][1]?.body)).toBe('grant_type=refresh_token&refresh_token=refresh-1')
        expect(fetch.mock.calls[2][0]).toBe('https://firestore.googleapis.com/v1/projects/demo/x?m=a')
        expect(fetch.mock.calls[2][1]).toMatchObject({ method: 'PATCH', headers: { authorization: 'Bearer id-1' } })
    })

    it('saves a rotated refresh token for this user only', async () => {
        saveComputer()
        const fetch = fakeFetch(tokens('refresh-2'), answer(200, {}))
        const { client } = await connect({ root, project: 'demo', fetch })

        await client.get('/x')

        expect(JSON.parse(readFileSync(file(), 'utf8'))).toEqual({ ...SAVED, refreshToken: 'refresh-2' })
        expect(statSync(file()).mode & 0o777).toBe(0o600)
        expect(readdirSync(root)).toEqual(['computer.json'])
    })

    it.each([
        ['keeps what was changed meanwhile', { ...SAVED, version: '2' }, { ...SAVED, version: '2', refreshToken: 'refresh-2' }],
        ['leaves another user’s file alone', { ...SAVED, uid: 'uid2' }, { ...SAVED, uid: 'uid2' }],
    ])('when saving a new token, %s', async (_, meanwhile, expected) => {
        saveComputer()
        const fetch = fakeFetch()
        fetch.mockImplementationOnce(async () => {
            saveComputer(meanwhile)
            return tokens('refresh-2')
        })
        fetch.mockResolvedValueOnce(answer(200, {}))
        const { client } = await connect({ root, project: 'demo', fetch })

        await client.get('/x')

        expect(JSON.parse(readFileSync(file(), 'utf8'))).toEqual(expected)
    })

    it('returns a refused request when asked to, and otherwise throws without any token', async () => {
        saveComputer()
        const fetch = fakeFetch(tokens(), answer(404, {}), answer(403, { error: 'id-1' }))
        const { client } = await connect({ root, project: 'demo', fetch })

        const missing = await client.get('/x', { resolveOnHTTPError: true })
        const refused = client.get('/x')

        expect(missing.status).toBe(404)
        await expect(refused).rejects.toThrow(/^Firestore answered 403$/)
    })

    it('says nothing of the key or token when signing in fails', async () => {
        saveComputer()
        const fetch = fakeFetch(answer(400, { error: 'refresh-1' }))
        const { client } = await connect({ root, project: 'demo', fetch })

        await expect(client.get('/x')).rejects.toThrow(/^Could not sign in: 400$/)
    })

    it.each([
        ['is not JSON', '{"refreshToken":"refresh-1"'],
        ['has a uid that is not one', { ...SAVED, uid: '../a' }],
        ['has no refresh token', { ...SAVED, refreshToken: '' }],
    ])('refuses a computer.json that %s', async (_, data) => {
        saveComputer(data)

        const result = connect({ root, project: 'demo' })

        await expect(result).rejects.toThrow(/^computer\.json can not be used$/)
    })
})

describe('the store on a connected computer', () => {
    const patch = jest.fn<(...args: unknown[]) => Promise<object>>(async () => ({}))
    const store = createStore({ patch }, 'demo', { uid: 'uid1' })

    it.each(['agentJobs/a1', 'agentPackets/a1'])('marks %s as its own', async (target) => {
        await store.write(target, { agent: 'a' })

        expect(patch.mock.calls.at(-1)![1]).toEqual({
            fields: { agent: { stringValue: 'a' }, computer: { stringValue: 'uid1' } },
        })
    })

    it('touches only its own lastSeenAt', async () => {
        await store.seen(new Date('2026-12-28T00:00:00Z'))

        const [url, body, options] = patch.mock.calls.at(-1)! as [string, unknown, { queryParams: URLSearchParams }]
        expect(url).toBe('/projects/demo/databases/(default)/documents/agentComputers/uid1')
        expect(body).toEqual({ fields: { lastSeenAt: { timestampValue: '2026-12-28T00:00:00.000Z' } } })
        expect(options.queryParams.toString()).toBe('updateMask.fieldPaths=lastSeenAt&currentDocument.exists=true')
    })

    it.each(['agentComputers/uid1', 'agentLimits/latest', 'agentLimits/uid1_xyz'])('refuses to write %s', async (target) => {
        await expect(store.write(target, {})).rejects.toThrow('Refused')
    })

    it('adds nothing and touches nothing on the owner’s computer', async () => {
        const owner = createStore({ patch }, 'demo')

        await owner.write('agentJobs/a1', {})

        expect(patch.mock.calls.at(-1)![1]).toEqual({ fields: {} })
        await expect(owner.seen(new Date())).rejects.toThrow('Refused')
    })
})

describe('the Claude account', () => {
    const config = (oauthAccount: unknown) =>
        writeFileSync(path.join(root, '.claude.json'), JSON.stringify({ oauthAccount }))

    it('is the one the desktop app names', () => {
        config({ accountUuid: 'other', emailAddress: 'other@example.com' })

        const account = accountOf({ CLAUDE_CODE_ACCOUNT_UUID: ACCOUNT, CLAUDE_CODE_USER_EMAIL: EMAIL }, root)

        expect(account).toEqual({ uuid: ACCOUNT, email: EMAIL })
    })

    it('is else read from .claude.json, in CLAUDE_CONFIG_DIR when set', () => {
        config({ accountUuid: ACCOUNT, emailAddress: EMAIL })

        const account = accountOf({ CLAUDE_CODE_ACCOUNT_UUID: 'half', CLAUDE_CONFIG_DIR: root }, '/nowhere')

        expect(account).toEqual({ uuid: ACCOUNT, email: EMAIL })
        expect(accountOf({}, root)).toEqual({ uuid: ACCOUNT, email: EMAIL })
    })

    it.each([undefined, {}, { accountUuid: ACCOUNT }])('is unknown with %j', (oauthAccount) => {
        config(oauthAccount)

        expect(accountOf({}, root)).toBeNull()
    })

    it('names the limits document and who saved it', () => {
        const now = new Date()

        const write = limitsWrite({ weeklyPercent: 2 }, { uuid: ACCOUNT, email: EMAIL }, null, now)

        expect(write).toEqual({
            path: `agentLimits/main_${ACCOUNT16}`,
            data: { weeklyPercent: 2, savedAt: now, account: EMAIL, computer: 'main' },
        })
    })
})

describe('last seen', () => {
    it('is due again only after ten minutes', () => {
        const folder = path.join(root, 'state')
        const now = Date.now()

        markSeen(folder, now)

        expect(isSeenDue(folder, now + 9 * 60_000)).toBe(false)
        expect(isSeenDue(folder, now + 10 * 60_000)).toBe(true)
        expect(isSeenDue(path.join(root, 'none'), now)).toBe(true)
    })
})

describe('the limits command, dry', () => {
    const run = (computer: unknown, env: Record<string, string>) => {
        cpSync(path.resolve('scripts'), path.join(root, 'scripts'), { recursive: true })
        if (computer) saveComputer(computer)
        mkdirSync(path.join(root, 'tmp'))
        return spawnSync(process.execPath, [path.join(root, 'scripts/agent-usage.mjs'), 'limits', '1', '2', '--dry-run'], {
            env: { PATH: process.env.PATH, HOME: root, TMPDIR: path.join(root, 'tmp'), ...env },
            encoding: 'utf8',
        })
    }
    const known = { CLAUDE_CODE_ACCOUNT_UUID: ACCOUNT, CLAUDE_CODE_USER_EMAIL: EMAIL }

    it('saves the account’s limits and touches a connected computer', () => {
        const result = run(SAVED, known)

        const writes = result.stdout.trim().split('\n').map((line) => JSON.parse(line))
        expect(result.status).toBe(0)
        expect(writes.map((write) => write.path)).toEqual([`agentLimits/uid1_${ACCOUNT16}`, 'agentComputers/uid1'])
        expect(writes[0].data).toMatchObject({ account: EMAIL, computer: 'uid1', weeklyPercent: 2 })
        expect(result.stdout).not.toContain('refresh-1')
    })

    it.each([
        ['no account is known', undefined, {}],
        ['computer.json is broken', 'refresh-1{', known],
    ])('saves nothing and exits 0 when %s', (_, computer, env) => {
        const result = run(computer, env)

        expect(result.status).toBe(0)
        expect(result.stdout).toBe('')
        expect(result.stderr).not.toContain('refresh-1')
    })
})
