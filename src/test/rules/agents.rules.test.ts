import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc } from 'firebase/firestore'

const ROLES = ['admin', 'ceo', 'finance', 'editor', 'developer', 'hr', 'qa', 'intern', 'uiux'] as const
const emailFor = (role: string) => `${role}@example.com`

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

const job = { agent: 'nethmi', title: 'Test the page', status: 'done' }
const limits = { fiveHourPercent: 10, weeklyPercent: 20 }
const packets = { agent: 'nethmi', packets: [], totals: {} }

const DOCUMENTS = [
    { collectionName: 'agentJobs', id: 'job1', data: job },
    { collectionName: 'agentLimits', id: 'latest', data: limits },
    { collectionName: 'agentPackets', id: 'job1', data: packets },
]

beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        for (const role of ROLES) {
            await setDoc(doc(db, 'staff', emailFor(role)), { email: emailFor(role), name: role, role })
        }
        for (const { collectionName, id, data } of DOCUMENTS) await setDoc(doc(db, collectionName, id), data)
    })
})

const signedIn = (email: string, isVerified = true) =>
    testEnv.authenticatedContext(email, { email, email_verified: isVerified }).firestore()

const CALLERS = [
    ...ROLES.map((role) => ({ who: role as string, db: () => signedIn(emailFor(role)) })),
    { who: 'a visitor', db: () => testEnv.unauthenticatedContext().firestore() },
    { who: 'an unverified admin', db: () => signedIn(emailFor('admin'), false) },
    { who: 'someone never invited', db: () => signedIn('x@example.com') },
]
const OUTSIDERS = CALLERS.filter(({ who }) => who !== 'admin')

describe.each(DOCUMENTS)('$collectionName', ({ collectionName, id, data }) => {
    it('can be opened by admin', async () => {
        await assertSucceeds(getDoc(doc(signedIn(emailFor('admin')), collectionName, id)))
    })

    it('can be listed by admin', async () => {
        await assertSucceeds(getDocs(collection(signedIn(emailFor('admin')), collectionName)))
    })

    it.each(OUTSIDERS)('cannot be opened by $who', async ({ db }) => {
        await assertFails(getDoc(doc(db(), collectionName, id)))
    })

    it.each(OUTSIDERS)('cannot be listed by $who', async ({ db }) => {
        await assertFails(getDocs(collection(db(), collectionName)))
    })

    it.each(CALLERS)('cannot be created by $who', async ({ db }) => {
        await assertFails(setDoc(doc(db(), collectionName, 'other'), data))
    })

    it.each(CALLERS)('cannot be changed by $who', async ({ db }) => {
        await assertFails(updateDoc(doc(db(), collectionName, id), { changed: true }))
    })

    it.each(CALLERS)('cannot be deleted by $who', async ({ db }) => {
        await assertFails(deleteDoc(doc(db(), collectionName, id)))
    })
})

describe('the listener query', () => {
    it('is allowed for admin, newest 200 jobs', async () => {
        const jobs = collection(signedIn(emailFor('admin')), 'agentJobs')

        await assertSucceeds(getDocs(query(jobs, orderBy('startedAt', 'desc'), limit(200))))
    })
})
