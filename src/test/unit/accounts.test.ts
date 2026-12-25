import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { signOut, type Auth } from 'firebase/auth'
import { addAccount, otherAccounts, rememberAccount, signOutAccount, switchAccount } from '../../lib/accounts'
import { currentSlot, readAccounts, reloadPage, saveAccounts, setCurrentSlot } from '../../lib/accountSlots'

jest.mock('firebase/auth', () => ({ signOut: jest.fn() }))
// The slot this page's app was started with; empty unless a test says otherwise.
let mockLoadedSlot = ''

jest.mock('../../firebase/config', () => ({
    get loadedSlot() {
        return mockLoadedSlot
    },
    auth: { slot: 'current' },
    authFor: (slot: string) => ({ slot }),
}))
// jsdom cannot reload, and its `location` cannot be replaced.
jest.mock('../../lib/accountSlots', () => ({
    ...jest.requireActual<typeof import('../../lib/accountSlots')>('../../lib/accountSlots'),
    reloadPage: jest.fn(),
}))

const amaya = { slot: '', email: 'amaya@example.com', name: 'Amaya' }
const nimal = { slot: 'account-1', email: 'nimal@example.com', name: 'Nimal' }

const signedOutSlots = () => jest.mocked(signOut).mock.calls.map(([auth]) => (auth as Auth & { slot: string }).slot)

beforeEach(() => {
    localStorage.clear()
    mockLoadedSlot = ''
})

afterEach(() => {
    jest.restoreAllMocks()
})

describe('the saved slots', () => {
    it('starts on the default app with nobody remembered', () => {
        expect([currentSlot(), readAccounts()]).toEqual(['', []])
    })

    it.each(['not json', '{}', 'null', '[null, 1, {"slot": 1}]'])('ignores a saved list of %s', (saved) => {
        localStorage.setItem('jts.accounts', saved)

        expect(readAccounts()).toEqual([])
    })

    it('works when localStorage throws', () => {
        const refuse = () => {
            throw new Error('SecurityError')
        }
        jest.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
        jest.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)

        setCurrentSlot('account-1')
        saveAccounts([amaya])

        expect([currentSlot(), readAccounts()]).toEqual(['', []])
    })

    it('works when localStorage is missing', () => {
        jest.spyOn(globalThis, 'localStorage', 'get').mockReturnValue(undefined as unknown as Storage)

        saveAccounts([amaya])

        expect([currentSlot(), readAccounts()]).toEqual(['', []])
    })
})

describe('otherAccounts', () => {
    it('leaves out the current person', () => {
        saveAccounts([amaya, nimal])
        mockLoadedSlot = 'account-1'

        expect(otherAccounts()).toEqual([amaya])
    })
})

describe('rememberAccount', () => {
    it('keeps only the slot, email and name', async () => {
        await rememberAccount({ ...amaya, role: 'admin', password: 'x' } as typeof amaya)

        expect(readAccounts()).toEqual([amaya])
    })

    it('replaces whoever was in this slot', async () => {
        saveAccounts([amaya])

        await rememberAccount({ email: 'nimal@example.com', name: 'Nimal' })

        expect(readAccounts()).toEqual([{ ...nimal, slot: '' }])
    })

    it('signs out nobody when the same person signs in again', async () => {
        saveAccounts([amaya])

        await rememberAccount(amaya)

        expect(signedOutSlots()).toEqual([])
    })

    it('drops an older slot of the same email and signs it out', async () => {
        saveAccounts([amaya, nimal])
        mockLoadedSlot = 'account-2'

        await rememberAccount(nimal)

        expect([readAccounts(), signedOutSlots()]).toEqual([[amaya, { ...nimal, slot: 'account-2' }], ['account-1']])
    })
})

describe('switchAccount', () => {
    it('changes the slot and reloads', () => {
        switchAccount('account-1')

        expect(currentSlot()).toBe('account-1')
        expect(reloadPage).toHaveBeenCalled()
    })
})

describe('addAccount', () => {
    it('moves to an unused slot and reloads', () => {
        saveAccounts([amaya, nimal])

        addAccount()

        expect(['', 'account-1']).not.toContain(currentSlot())
        expect(reloadPage).toHaveBeenCalled()
    })
})

describe('signOutAccount', () => {
    it('signs out and forgets only the current person', async () => {
        saveAccounts([amaya, nimal])
        mockLoadedSlot = 'account-1'

        await signOutAccount()

        expect([readAccounts(), signedOutSlots()]).toEqual([[amaya], ['current']])
    })

    it('forgets this page’s person after another tab switched', async () => {
        saveAccounts([amaya, nimal])
        setCurrentSlot('account-1')

        await signOutAccount()

        expect(readAccounts()).toEqual([nimal])
    })
})
