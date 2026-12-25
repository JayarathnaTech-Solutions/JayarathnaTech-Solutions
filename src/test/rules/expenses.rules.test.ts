import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import type { StaffRole } from '../../types'

const REFUSED: StaffRole[] = ['editor', 'developer', 'hr', 'qa', 'intern', 'uiux']

const expense = {
    title: 'Domain renewal',
    project: 'Ticketing Platform',
    category: 'hosting',
    amount: 4500.5,
    currency: 'LKR',
    spentOn: '2026-12-20',
    createdBy: 'admin@example.com',
    createdAt: new Date(),
}

let testEnv: RulesTestEnvironment

beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
        projectId: 'demo-jayarathnatech',
        firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    })
})

afterAll(async () => {
    await testEnv.cleanup()
})

afterEach(async () => {
    await testEnv.clearFirestore()
})

beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        await Promise.all(
            (['admin', ...REFUSED] as StaffRole[]).map((role) => setDoc(doc(db, 'staff', `${role}@example.com`), { role })),
        )
        await setDoc(doc(db, 'expenses', 'saved'), expense)
    })
})

const signedInAs = (who: string) => testEnv.authenticatedContext(who, { email: `${who}@example.com`, email_verified: true }).firestore()

describe('expenses', () => {
    it('lets an admin list them', async () => {
        await assertSucceeds(getDocs(collection(signedInAs('admin'), 'expenses')))
    })

    it('lets an admin add one', async () => {
        await assertSucceeds(setDoc(doc(signedInAs('admin'), 'expenses', 'new'), expense))
    })

    it('lets an admin correct one', async () => {
        await assertSucceeds(updateDoc(doc(signedInAs('admin'), 'expenses', 'saved'), { amount: 5000, project: '' }))
    })

    it('lets an admin delete one', async () => {
        await assertSucceeds(deleteDoc(doc(signedInAs('admin'), 'expenses', 'saved')))
    })

    it.each([...REFUSED, 'outsider'])('does not let %s read one', async (who) => {
        await assertFails(getDoc(doc(signedInAs(who), 'expenses', 'saved')))
    })

    it.each([...REFUSED, 'outsider'])('does not let %s add one', async (who) => {
        await assertFails(setDoc(doc(signedInAs(who), 'expenses', 'new'), { ...expense, createdBy: `${who}@example.com` }))
    })

    it.each([...REFUSED, 'outsider'])('does not let %s change one', async (who) => {
        await assertFails(updateDoc(doc(signedInAs(who), 'expenses', 'saved'), { amount: 1 }))
    })

    it.each([...REFUSED, 'outsider'])('does not let %s delete one', async (who) => {
        await assertFails(deleteDoc(doc(signedInAs(who), 'expenses', 'saved')))
    })

    it('is closed to visitors who are not signed in', async () => {
        await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'expenses', 'saved')))
    })

    it.each([
        ['an empty title', { title: '' }],
        ['a title that is not text', { title: 5 }],
        ['a project that is not text', { project: null }],
        ['an unknown category', { category: 'party' }],
        ['a zero amount', { amount: 0 }],
        ['a negative amount', { amount: -5 }],
        ['an amount saved as text', { amount: '4500' }],
        ['an unknown currency', { currency: 'EUR' }],
        ['a date in another format', { spentOn: '20/12/2026' }],
        ['someone else as the person who added it', { createdBy: 'other@example.com' }],
        ['a field the app does not have', { paid: true }],
    ])('rejects %s', async (_problem, change) => {
        await assertFails(setDoc(doc(signedInAs('admin'), 'expenses', 'new'), { ...expense, ...change }))
    })

    it('keeps who added it when it is corrected', async () => {
        await assertFails(updateDoc(doc(signedInAs('admin'), 'expenses', 'saved'), { createdBy: 'other@example.com' }))
    })
})
