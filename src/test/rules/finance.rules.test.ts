import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore'

const FINANCE_EMAIL = 'finance@example.com'
const ADMIN_EMAIL = 'admin@example.com'
const HR_EMAIL = 'hr@example.com'
const QA_EMAIL = 'qa@example.com'
const EDITOR_EMAIL = 'editor@example.com'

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
        await setDoc(doc(db, 'staff', FINANCE_EMAIL), { email: FINANCE_EMAIL, name: 'Finance', role: 'finance' })
        await setDoc(doc(db, 'staff', ADMIN_EMAIL), { email: ADMIN_EMAIL, name: 'Admin', role: 'admin' })
        await setDoc(doc(db, 'staff', HR_EMAIL), { email: HR_EMAIL, name: 'HR', role: 'hr' })
        await setDoc(doc(db, 'staff', QA_EMAIL), { email: QA_EMAIL, name: 'QA', role: 'qa' })
        await setDoc(doc(db, 'staff', EDITOR_EMAIL), { email: EDITOR_EMAIL, name: 'Editor', role: 'editor' })
    })
})

const signedInAs = (email: string, isVerified = true) =>
    testEnv.authenticatedContext(email, { email, email_verified: isVerified }).firestore()

describe('the finance role', () => {
    it.each(['quotes', 'invoices', 'receipts', 'expenses', 'customers', 'engagements'])('can list %s', async (path) => {
        await assertSucceeds(getDocs(collection(signedInAs(FINANCE_EMAIL), path)))
    })

    it('can read the bank account printed on quotes', async () => {
        await assertSucceeds(getDoc(doc(signedInAs(FINANCE_EMAIL), 'settings', 'bankDetails')))
    })

    it('can issue an invoice', async () => {
        const db = signedInAs(FINANCE_EMAIL)
        const batch = writeBatch(db)
        batch.set(doc(db, 'counters', 'invoices'), { last: 1 })
        batch.set(doc(db, 'invoices', 'INV-000001'), {
            number: 'INV-000001',
            items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1000 }],
            currency: 'LKR',
            total: 1000,
            amountPaid: 0,
        })

        await assertSucceeds(batch.commit())
    })

    it('can save a quote', async () => {
        await assertSucceeds(setDoc(doc(signedInAs(FINANCE_EMAIL), 'quotes', 'q1'), { clientName: 'Amaya', status: 'draft' }))
    })

    it('can add a customer', async () => {
        await assertSucceeds(setDoc(doc(signedInAs(FINANCE_EMAIL), 'customers', 'c1'), { name: 'Amaya' }))
    })

    it('can add an expense', async () => {
        await assertSucceeds(
            setDoc(doc(signedInAs(FINANCE_EMAIL), 'expenses', 'e1'), {
                title: 'Domain',
                project: '',
                category: 'hosting',
                amount: 4500,
                currency: 'LKR',
                spentOn: '2026-12-20',
                createdBy: FINANCE_EMAIL,
                createdAt: new Date(),
            }),
        )
    })

    it.each(['staff', 'staffRecords', 'agreements'])('cannot list %s', async (path) => {
        await assertFails(getDocs(collection(signedInAs(FINANCE_EMAIL), path)))
    })

    it('cannot give anyone access', async () => {
        await assertFails(setDoc(doc(signedInAs(FINANCE_EMAIL), 'staff', 'new@example.com'), { role: 'editor' }))
    })

    it('cannot make itself an admin', async () => {
        await assertFails(updateDoc(doc(signedInAs(FINANCE_EMAIL), 'staff', FINANCE_EMAIL), { role: 'admin' }))
    })

    it('cannot change the bank account', async () => {
        await assertFails(setDoc(doc(signedInAs(FINANCE_EMAIL), 'settings', 'bankDetails'), { accountNumber: '1' }))
    })
})

// It opens the company's accounts, so like admin it is not HR's to hand out.
describe('giving someone the finance role', () => {
    it('is allowed for an admin', async () => {
        await assertSucceeds(setDoc(doc(signedInAs(ADMIN_EMAIL), 'staff', 'new@example.com'), { role: 'finance' }))
    })

    it('is refused for hr on a new person', async () => {
        await assertFails(setDoc(doc(signedInAs(HR_EMAIL), 'staff', 'new@example.com'), { role: 'finance' }))
    })

    it('is refused for hr on someone already there', async () => {
        await assertFails(updateDoc(doc(signedInAs(HR_EMAIL), 'staff', QA_EMAIL), { role: 'finance' }))
    })

    it('leaves that person out of hr’s reach', async () => {
        await assertFails(updateDoc(doc(signedInAs(HR_EMAIL), 'staff', FINANCE_EMAIL), { role: 'qa' }))
        await assertFails(deleteDoc(doc(signedInAs(HR_EMAIL), 'staff', FINANCE_EMAIL)))
    })
})

// Anyone can register a password login with an address that isn't theirs.
describe('a login whose email was never verified', () => {
    it('cannot read the staff doc of that address', async () => {
        await assertFails(getDoc(doc(signedInAs(ADMIN_EMAIL, false), 'staff', ADMIN_EMAIL)))
    })

    it('cannot rename the person behind it', async () => {
        await assertFails(updateDoc(doc(signedInAs(QA_EMAIL, false), 'staff', QA_EMAIL), { name: 'Someone else' }))
    })

    it.each([
        ['admin', ADMIN_EMAIL, 'invoices'],
        ['finance', FINANCE_EMAIL, 'invoices'],
        ['hr', HR_EMAIL, 'staff'],
        ['editor', EDITOR_EMAIL, 'testimonialInvites'],
    ])('gets no %s access', async (_role, email, path) => {
        await assertFails(getDocs(collection(signedInAs(email, false), path)))
    })
})
