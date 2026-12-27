/// <reference types="node" />
import { describe, expect, it, jest } from '@jest/globals'
import { check } from '../../../scripts/agentTeam/check.cjs'
import { publish } from '../../../scripts/agentTeam/publish.cjs'
import { createStore } from '../../../scripts/agentTeam/store.cjs'

const BASE = '/projects/demo/databases/(default)/documents/agentBundle'
const VERSION = 'a'.repeat(40)
const OLD = 'b'.repeat(40)
const BUNDLE = { version: VERSION, sha256: 'c'.repeat(64), parts: [Buffer.from('one'), Buffer.from('two')] }

const fakeClient = (published: string | null, documents: string[] = []) => {
    const calls: string[] = []
    const client = {
        get: jest.fn(async (url: string) => {
            if (url === `${BASE}/current`) {
                if (published === null) return { status: 404, body: {} }
                return { status: 200, body: { fields: { version: { stringValue: published } } } }
            }
            return { status: 200, body: { documents: documents.map((id) => ({ name: `projects/demo/x/agentBundle/${id}` })) } }
        }),
        patch: jest.fn(async (url: string) => void calls.push(`write ${url.slice(BASE.length + 1)}`)),
        delete: jest.fn(async (url: string) => void calls.push(`delete ${url.slice(BASE.length + 1)}`)),
    }
    return { client, calls }
}

describe('publish', () => {
    it('writes the parts, then current, then deletes the older parts', async () => {
        const { client, calls } = fakeClient(OLD, ['current', `${OLD}-0`, `${VERSION}-0`, `${VERSION}-1`])

        await publish(BUNDLE, createStore(client, 'demo'))

        expect(calls).toEqual([`write ${VERSION}-0`, `write ${VERSION}-1`, 'write current', `delete ${OLD}-0`])
    })

    it('writes nothing when the published version has the same content', async () => {
        const { client, calls } = fakeClient(VERSION)

        const result = await publish(BUNDLE, createStore(client, 'demo'))

        expect(result).toEqual({ isUnchanged: true, deleted: 0 })
        expect(calls).toEqual([])
    })

    it('publishes the first time, when there is no current', async () => {
        const { client, calls } = fakeClient(null)

        await publish(BUNDLE, createStore(client, 'demo'))

        expect(calls).toContain('write current')
    })

    it('stops before current when a part cannot be written', async () => {
        const { client, calls } = fakeClient(OLD)
        client.patch.mockRejectedValueOnce(new Error('offline'))

        const result = publish(BUNDLE, createStore(client, 'demo'))

        await expect(result).rejects.toThrow('offline')
        expect(calls).toEqual([])
    })
})

describe('the publisher store', () => {
    it.each(['agentJobs/x', 'agentBundle/../staff/x', 'agentBundle/other', `agentBundle/${VERSION}-0/x/y`])(
        'refuses to write %s',
        async (target) => {
            const { client, calls } = fakeClient(null)

            const result = createStore(client, 'demo').write(target, {})

            await expect(result).rejects.toThrow('Refused')
            expect(calls).toEqual([])
        },
    )

    it.each(['agentBundle/current', 'staff/someone-1'])('refuses to delete %s', async (target) => {
        const { client, calls } = fakeClient(null)

        const result = createStore(client, 'demo').remove(target)

        await expect(result).rejects.toThrow('Refused')
        expect(calls).toEqual([])
    })

    it('says when the sign-in may not read', async () => {
        const { client } = fakeClient(null)
        client.get.mockResolvedValueOnce({ status: 403, body: {} })

        const result = createStore(client, 'demo').publishedVersion()

        await expect(result).rejects.toThrow('403')
    })
})

const command = (script: string) => ({ hooks: [{ command: `node /x/scripts/${script} hook` }] })
const SETTINGS = {
    enabledPlugins: { 'jayarathnatechsolutions@skills-dir': true },
    hooks: {
        SubagentStart: [command('agent-usage.mjs'), command('agent-skills.mjs')],
        SubagentStop: [command('agent-usage.mjs')],
        Stop: [command('agent-usage.mjs')],
        UserPromptSubmit: [command('agent-usage.mjs')],
        PostToolUse: [command('agent-review.mjs')],
        SessionStart: [command('agent-review.mjs')],
    },
}

const healthy = {
    nodeVersion: '22.1.0',
    readSettings: () => SETTINGS,
    isGhSignedIn: () => true,
    publishedVersion: async () => VERSION,
    localVersion: () => VERSION,
}

describe('check', () => {
    it('says everything is ready, and reminds about Claude in Chrome', async () => {
        const report = await check(healthy)

        expect(report.isReady).toBe(true)
        expect(report.lines.join('\n')).toContain('Claude in Chrome extension must be signed in to the same Claude account')
    })

    it.each([
        ['an old Node', { nodeVersion: '18.0.0' }, 'Node 20 or newer'],
        ['missing hooks', { readSettings: () => ({ ...SETTINGS, hooks: {} }) }, 'SubagentStop'],
        ['a disabled plugin', { readSettings: () => ({ ...SETTINGS, enabledPlugins: {} }) }, 'plugin is not switched on'],
        ['unreadable settings', { readSettings: () => { throw new Error('bad') } }, 'settings.json could not be read'],
        ['no gh sign-in', { isGhSignedIn: () => false }, 'gh auth login'],
        ['no firebase sign-in', { publishedVersion: async () => { throw new Error('no') } }, 'firebase login'],
        ['an older published version', { publishedVersion: async () => OLD }, 'publish'],
        ['nothing published', { publishedVersion: async () => null }, 'publish'],
        ['a bundle that cannot be built', { localVersion: () => { throw new Error('scripts/agentConnect is missing') } }, 'agentConnect is missing'],
    ])('reports %s', async (_, change, expected) => {
        const report = await check({ ...healthy, ...change })

        expect(report.isReady).toBe(false)
        expect(report.lines.filter((line) => line.startsWith('PROBLEM')).join('\n')).toContain(expected)
    })
})
