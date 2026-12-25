// Who is signed in on this browser. Kept apart from Firebase because
// `firebase/config.ts` needs the current slot before it starts the app.
// Storage can be missing or throw (private windows, blocked cookies), and the
// site has to load anyway.
import type { ISavedAccount } from '../types'

const SLOT_KEY = 'jts.accountSlot'
const ACCOUNTS_KEY = 'jts.accounts'

const read = (key: string): string | null => {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

const write = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value)
    } catch {
        // Nothing to remember with: this browser stays on one account.
    }
}

const isSavedAccount = (value: unknown): value is ISavedAccount => {
    const account = value as Partial<ISavedAccount> | null
    return typeof account?.slot === 'string' && typeof account.email === 'string' && typeof account.name === 'string'
}

/** Name of the Firebase app holding the current sign-in; empty for the default one. */
export const currentSlot = (): string => read(SLOT_KEY) ?? ''

export const setCurrentSlot = (slot: string) => write(SLOT_KEY, slot)

export const readAccounts = (): ISavedAccount[] => {
    try {
        const saved: unknown = JSON.parse(read(ACCOUNTS_KEY) ?? '[]')
        return Array.isArray(saved) ? saved.filter(isSavedAccount) : []
    } catch {
        return []
    }
}

export const saveAccounts = (accounts: ISavedAccount[]) => write(ACCOUNTS_KEY, JSON.stringify(accounts))

/** A new app only starts on a fresh page load. */
export const reloadPage = () => window.location.reload()
