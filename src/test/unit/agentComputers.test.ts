import { describe, expect, it, jest } from '@jest/globals'
import { deleteDoc, getDocs, setDoc } from 'firebase/firestore'
import {
    agentComputerFromDoc,
    computerCommand,
    connectCommand,
    createConnectCode,
    deleteExpiredCodes,
    isComputerName,
} from '../../lib/agentComputers'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db, path) => path),
    doc: jest.fn((_db, path, id) => `${path}/${id}`),
    setDoc: jest.fn(),
    deleteDoc: jest.fn(),
    getDocs: jest.fn(),
    serverTimestamp: jest.fn(() => 'now'),
}))

const codeDoc = (id: string, expiresAt: number) => ({ id, data: () => ({ expiresAt: { toDate: () => new Date(expiresAt) } }) })

describe('agentComputers', () => {
    it.each(['Laptop', 'ගෙදර PC', 'ශ්‍රී office_2.0-b', 'a'.repeat(60)])('takes the name %s', (name) => {
        expect(isComputerName(name)).toBe(true)
    })

    it.each(['', '   ', 'a'.repeat(61), 'a"b', '$(rm)', 'a`b', 'a\\b', 'a\nb', "it's"])('refuses the name %j', (name) => {
        expect(isComputerName(name)).toBe(false)
    })

    it('saves a 32 character hex code that lasts 10 minutes', async () => {
        const before = Date.now()

        const created = await createConnectCode('Laptop')

        expect(created.code).toMatch(/^[0-9a-f]{32}$/)
        expect(jest.mocked(setDoc).mock.calls[0]).toEqual([`agentConnectCodes/${created.code}`, { name: 'Laptop', createdAt: 'now', expiresAt: new Date(created.expiresAt) }])
        expect(created.expiresAt - before).toBeLessThanOrEqual(10 * 60_000 + 1000)
        expect(created.expiresAt - before).toBeGreaterThanOrEqual(10 * 60_000)
    })

    it('deletes only the codes that have expired', async () => {
        jest.mocked(getDocs).mockResolvedValue({ docs: [codeDoc('old', Date.now() - 1000), codeDoc('fresh', Date.now() + 60_000)] } as never)

        await deleteExpiredCodes()

        expect(jest.mocked(deleteDoc).mock.calls).toEqual([['agentConnectCodes/old']])
    })

    it('writes the Linux command with the name in quotes', () => {
        const command = connectCommand('unix', 'abc', 'My PC')

        expect(command).toBe('curl -fsSL https://admin.jayarathnatechsolutions.com/connect.mjs -o jt-connect.mjs && node jt-connect.mjs abc test-api-key "My PC"')
    })

    it('writes the Windows command for PowerShell', () => {
        const command = connectCommand('windows', 'abc', 'My PC')

        expect(command).toBe('curl.exe -fsSL https://admin.jayarathnatechsolutions.com/connect.mjs -o jt-connect.mjs; node jt-connect.mjs abc test-api-key "My PC"')
    })

    it('points the update command at the Windows profile folder on Windows', () => {
        const command = computerCommand('windows', 'update')

        expect(command).toBe('node "$HOME\\.claude\\jayarathnatech-team\\connect.mjs" update')
    })

    it('reads a document with missing fields', () => {
        const computer = agentComputerFromDoc({ id: 'u1', data: () => ({}) })

        expect(computer).toEqual({ id: 'u1', name: '', code: '', system: 'linux', version: '', lastSeenAt: '' })
    })
})
