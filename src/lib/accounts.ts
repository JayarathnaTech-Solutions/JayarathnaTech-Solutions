import { signOut } from 'firebase/auth'
import { auth, authFor, loadedSlot } from '../firebase/config'
import { readAccounts, reloadPage, saveAccounts, setCurrentSlot } from './accountSlots'
import type { ISavedAccount, StaffMember } from '../types'

export const otherAccounts = (): ISavedAccount[] => readAccounts().filter((account) => account.slot !== loadedSlot)

export const rememberAccount = async ({ email, name }: Pick<StaffMember, 'email' | 'name'>): Promise<void> => {
    const slot = loadedSlot
    const saved = readAccounts()

    // Signed out before it is forgotten, so a failure leaves it listed.
    const older = saved.filter((account) => account.email === email && account.slot !== slot)
    await Promise.all(older.map((account) => signOut(authFor(account.slot))))

    saveAccounts([
        ...saved.filter((account) => account.email !== email && account.slot !== slot),
        { slot, email, name },
    ])
}

export const switchAccount = (slot: string): void => {
    setCurrentSlot(slot)
    reloadPage()
}

export const addAccount = (): void => switchAccount(`account-${Date.now().toString(36)}`)

export const signOutAccount = async (): Promise<void> => {
    await signOut(auth)
    saveAccounts(otherAccounts())
}
