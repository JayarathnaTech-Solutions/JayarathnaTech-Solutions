import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
    arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore'

const ADMIN_EMAIL = 'admin@example.com'
const EDITOR_EMAIL = 'editor@example.com'
const CUSTOMER_UID = 'customer-1-uid'
const CUSTOMER_EMAIL = 'customer1@example.com'

let testEnv: RulesTestEnvironment

beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
        projectId: 'demo-jayarathnatech',
        firestore: {
            rules: readFileSync('firestore.rules', 'utf8'),
            host: '127.0.0.1',
            port: 8080,
        },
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
        await setDoc(doc(db, 'staff', ADMIN_EMAIL), { email: ADMIN_EMAIL, name: 'Admin', role: 'admin', invitedBy: 'bootstrap', createdAt: new Date() })
        await setDoc(doc(db, 'staff', EDITOR_EMAIL), { email: EDITOR_EMAIL, name: 'Editor', role: 'editor', invitedBy: ADMIN_EMAIL, createdAt: new Date() })
        await setDoc(doc(db, 'customers', CUSTOMER_UID), { uid: CUSTOMER_UID, email: CUSTOMER_EMAIL, name: 'Customer', mustChangePassword: false, createdBy: ADMIN_EMAIL, createdAt: new Date() })
        await setDoc(doc(db, 'settings', 'bankDetails'), {
            bankName: 'Commercial Bank of Ceylon', accountName: 'JayarathnaTech Solutions', accountNumber: '1234567890', branchSwift: 'Colombo / CCEYLKLX',
        })
    })
})

function adminDb() {
    return testEnv.authenticatedContext('admin-uid', { email: ADMIN_EMAIL, email_verified: true }).firestore()
}
function editorDb() {
    return testEnv.authenticatedContext('editor-uid', { email: EDITOR_EMAIL, email_verified: true }).firestore()
}
function customerDb() {
    return testEnv.authenticatedContext(CUSTOMER_UID, { email: CUSTOMER_EMAIL, email_verified: true }).firestore()
}
function publicDb() {
    return testEnv.unauthenticatedContext().firestore()
}

describe('settings/bankDetails', () => {
    it('lets staff read it', async () => {
        await assertSucceeds(getDoc(doc(adminDb(), 'settings', 'bankDetails')))
        await assertSucceeds(getDoc(doc(editorDb(), 'settings', 'bankDetails')))
    })

    it('blocks a former portal customer who can still sign in', async () => {
        await assertFails(getDoc(doc(customerDb(), 'settings', 'bankDetails')))
    })

    it('blocks an unauthenticated read', async () => {
        await assertFails(getDoc(doc(publicDb(), 'settings', 'bankDetails')))
    })

    it('only allows admin to write it', async () => {
        await assertFails(
            setDoc(doc(editorDb(), 'settings', 'bankDetails'), { bankName: 'Hacked', accountName: '', accountNumber: '', branchSwift: '' }),
        )
        await assertFails(
            setDoc(doc(customerDb(), 'settings', 'bankDetails'), { bankName: 'Hacked', accountName: '', accountNumber: '', branchSwift: '' }),
        )
        await assertSucceeds(
            setDoc(doc(adminDb(), 'settings', 'bankDetails'), { bankName: 'Real Bank', accountName: 'JayarathnaTech', accountNumber: '9999', branchSwift: 'Colombo' }),
        )
    })
})

const OTHER_ROLES = ['ceo', 'finance', 'editor', 'developer', 'hr', 'qa', 'intern', 'uiux'] as const
const emailFor = (role: string) => `${role}@example.com`
const signedIn = (email: string, isVerified = true) =>
    testEnv.authenticatedContext(email, { email, email_verified: isVerified }).firestore()

const OUTSIDERS = [
    ...OTHER_ROLES.map((role) => ({ who: role as string, db: () => signedIn(emailFor(role)) })),
    { who: 'an unverified admin', db: () => signedIn(ADMIN_EMAIL, false) },
    { who: 'a visitor', db: () => publicDb() },
    { who: 'someone never invited', db: () => signedIn('x@example.com') },
]

const seedRoles = async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        for (const role of OTHER_ROLES) {
            await setDoc(doc(db, 'staff', emailFor(role)), { email: emailFor(role), name: role, role })
        }
    })
}

const skills = (db: ReturnType<typeof publicDb>) => doc(db, 'settings', 'agentSkills')
const switches = (off: unknown = ['shadcn']) => ({ off, updatedAt: serverTimestamp() })
const ids = (count: number) => Array.from({ length: count }, (_, index) => `skill-${index}`)

describe('settings/agentSkills', () => {
    beforeEach(seedRoles)

    const seedSwitches = async () => {
        await testEnv.withSecurityRulesDisabled(async (context) => {
            await setDoc(doc(context.firestore(), 'settings', 'agentSkills'), { off: ['vue'], updatedAt: new Date() })
        })
    }

    it('lets admin read it before it exists', async () => {
        await assertSucceeds(getDoc(skills(adminDb())))
    })

    it('lets admin read it', async () => {
        await seedSwitches()

        await assertSucceeds(getDoc(skills(adminDb())))
    })

    it.each(OUTSIDERS)('cannot be read by $who', async ({ db }) => {
        await seedSwitches()

        await assertFails(getDoc(skills(db())))
    })

    it.each(OUTSIDERS)('cannot be listed by $who', async ({ db }) => {
        await seedSwitches()

        await assertFails(getDocs(collection(db(), 'settings')))
    })

    it.each(OUTSIDERS)('cannot be created by $who', async ({ db }) => {
        await assertFails(setDoc(skills(db()), switches()))
    })

    it.each(OUTSIDERS)('cannot be changed by $who', async ({ db }) => {
        await seedSwitches()

        await assertFails(updateDoc(skills(db()), switches()))
    })

    it.each([0, 1, 200, 3000])('lets admin create it with %i ids', async (count) => {
        await assertSucceeds(setDoc(skills(adminDb()), switches(ids(count))))
    })

    it.each([
        ['switch a skill off', arrayUnion('shadcn')],
        ['switch a skill on', arrayRemove('shadcn')],
    ])('lets admin %s before the document exists', async (_what, change) => {
        await assertSucceeds(setDoc(skills(adminDb()), switches(change), { merge: true }))
    })

    it('lets admin change it', async () => {
        await seedSwitches()

        await assertSucceeds(setDoc(skills(adminDb()), switches(arrayUnion('shadcn')), { merge: true }))
    })

    it.each([
        ['an extra key', { ...switches(), note: 'x' }],
        ['text for off', switches('shadcn')],
        ['a map for off', switches({ shadcn: true })],
        ['a null off', switches(null)],
        ['no off', { updatedAt: serverTimestamp() }],
        ['no updatedAt', { off: [] }],
        ['text for updatedAt', { off: [], updatedAt: 'today' }],
        ['3001 ids', switches(ids(3001))],
    ])('refuses %s from admin', async (_what, data) => {
        await assertFails(setDoc(skills(adminDb()), data))
    })

    it('refuses an extra key merged into it', async () => {
        await seedSwitches()

        await assertFails(updateDoc(skills(adminDb()), { note: 'x' }))
    })

    it('cannot be deleted, even by admin', async () => {
        await seedSwitches()

        await assertFails(deleteDoc(skills(adminDb())))
    })
})

describe('the other settings', () => {
    beforeEach(seedRoles)

    it.each(['ceo', 'finance', 'editor'])('still lets %s read the bank details', async (role) => {
        await assertSucceeds(getDoc(doc(signedIn(emailFor(role)), 'settings', 'bankDetails')))
    })

    it.each(['developer', 'hr', 'qa', 'intern', 'uiux'])('still keeps the bank details from %s', async (role) => {
        await assertFails(getDoc(doc(signedIn(emailFor(role)), 'settings', 'bankDetails')))
    })

    it('still lets admin delete the bank details', async () => {
        await assertSucceeds(deleteDoc(doc(adminDb(), 'settings', 'bankDetails')))
    })
})
