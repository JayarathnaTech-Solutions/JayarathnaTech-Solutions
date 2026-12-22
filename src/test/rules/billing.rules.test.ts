import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    serverTimestamp,
    setDoc,
    updateDoc,
    writeBatch,
    type DocumentData,
} from 'firebase/firestore'

const ADMIN_EMAIL = 'admin@example.com'
const CUSTOMER_UID = 'customer-1-uid'

let testEnv: RulesTestEnvironment

const invoice = (overrides: DocumentData = {}) => ({
    number: 'INV-000001',
    items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1000 }],
    currency: 'LKR',
    total: 1000,
    amountPaid: 0,
    ...overrides,
})

const receipt = (overrides: DocumentData = {}) => ({
    number: 'RCT-000001',
    invoiceId: 'INV-000001',
    amount: 400,
    ...overrides,
})

// What the old engagements feature stored.
const legacyInvoice = (overrides: DocumentData = {}) => ({
    engagementId: 'eng1',
    customerId: CUSTOMER_UID,
    type: 'advance',
    amount: 1000,
    currency: 'LKR',
    status: 'pending',
    ...overrides,
})

const seed = (documents: Record<string, DocumentData>) =>
    testEnv.withSecurityRulesDisabled(async (context) => {
        for (const [path, data] of Object.entries(documents)) await setDoc(doc(context.firestore(), path), data)
    })

const staffDb = (role: string) =>
    testEnv.authenticatedContext(`${role}-uid`, { email: `${role}@example.com`, email_verified: true }).firestore()
const adminDb = () => staffDb('admin')
const customerDb = () =>
    testEnv.authenticatedContext(CUSTOMER_UID, { email: 'customer@example.com', email_verified: true }).firestore()

const voiding = (overrides: DocumentData = {}) => ({
    voidedAt: serverTimestamp(),
    voidedBy: ADMIN_EMAIL,
    voidReason: 'Wrong customer',
    ...overrides,
})

const issueInvoice = (data = invoice(), last = 1) => {
    const db = adminDb()
    const batch = writeBatch(db)
    batch.set(doc(db, 'counters/invoices'), { last })
    batch.set(doc(db, `invoices/${data.number}`), data)
    return batch.commit()
}

const recordPayment = (amountPaid: number, data = receipt()) => {
    const db = adminDb()
    const batch = writeBatch(db)
    batch.set(doc(db, 'counters/receipts'), { last: 1 })
    batch.set(doc(db, `receipts/${data.number}`), data)
    batch.update(doc(db, `invoices/${data.invoiceId}`), { amountPaid })
    return batch.commit()
}

beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
        projectId: 'demo-jayarathnatech',
        firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    })
})

afterAll(() => testEnv.cleanup())

afterEach(() => testEnv.clearFirestore())

beforeEach(() =>
    seed(
        Object.fromEntries(
            ['admin', 'editor', 'developer', 'hr'].map((role) => [
                `staff/${role}@example.com`,
                { email: `${role}@example.com`, name: role, role },
            ]),
        ),
    ),
)

describe('billing access', () => {
    const paths = ['invoices', 'receipts', 'customers', 'engagements']

    it.each(paths)('lets an admin list %s', async (path) => {
        const read = getDocs(collection(adminDb(), path))

        await assertSucceeds(read)
    })

    it.each(paths.flatMap((path) => ['editor', 'developer', 'hr'].map((role) => [role, path])))(
        'stops %s listing %s',
        async (role, path) => {
            const read = getDocs(collection(staffDb(role), path))

            await assertFails(read)
        },
    )

    // Portal logins still exist in Firebase Auth after the portal was removed.
    it.each([`customers/${CUSTOMER_UID}`, 'invoices/old1', 'engagements/eng1', 'engagements/eng1/messages/m1'])(
        'stops a former portal customer reading their own %s',
        async (path) => {
            await seed({ [path]: { customerId: CUSTOMER_UID, name: 'Customer' } })

            const read = getDoc(doc(customerDb(), path))

            await assertFails(read)
        },
    )

    it('no longer accepts new engagements', async () => {
        const write = setDoc(doc(adminDb(), 'engagements/eng1'), { title: 'New' })

        await assertFails(write)
    })
})

describe('customers', () => {
    it('lets an admin add a contact without a login', async () => {
        const write = setDoc(doc(adminDb(), 'customers/c1'), { name: 'Amaya', email: '' })

        await assertSucceeds(write)
    })

    it('rejects a contact without a name', async () => {
        const write = setDoc(doc(adminDb(), 'customers/c1'), { name: '', email: 'a@example.com' })

        await assertFails(write)
    })

    it('stops an editor adding one', async () => {
        const write = setDoc(doc(staffDb('editor'), 'customers/c1'), { name: 'Amaya' })

        await assertFails(write)
    })
})

describe('issuing an invoice', () => {
    it('accepts the first number together with its counter', async () => {
        const write = issueInvoice()

        await assertSucceeds(write)
    })

    it('accepts the number after the last one', async () => {
        await seed({ 'counters/invoices': { last: 9 } })

        const write = issueInvoice(invoice({ number: 'INV-000010' }), 10)

        await assertSucceeds(write)
    })

    it.each([
        ['a skipped number', invoice({ number: 'INV-000005' }), 1],
        ['a counter that jumps', invoice({ number: 'INV-000005' }), 5],
        ['no items', invoice({ items: [] }), 1],
        ['a zero total', invoice({ total: 0 }), 1],
        ['an unknown currency', invoice({ currency: 'EUR' }), 1],
        ['money already paid', invoice({ amountPaid: 10 }), 1],
        ['a void mark', invoice({ voidedAt: 'now' }), 1],
    ])('rejects %s', async (_case, data, last) => {
        const write = issueInvoice(data, last)

        await assertFails(write)
    })

    it('rejects an invoice that does not take a number', async () => {
        const write = setDoc(doc(adminDb(), 'invoices/INV-000001'), invoice())

        await assertFails(write)
    })

    it('never hands out a number twice', async () => {
        await seed({ 'counters/invoices': { last: 1 }, 'invoices/INV-000001': invoice() })

        const write = issueInvoice(invoice({ total: 5 }), 1)

        await assertFails(write)
    })
})

describe('an issued invoice', () => {
    beforeEach(() => seed({ 'invoices/INV-000001': invoice() }))

    it('cannot have its total changed', async () => {
        const write = updateDoc(doc(adminDb(), 'invoices/INV-000001'), { total: 1 })

        await assertFails(write)
    })

    it('cannot be deleted', async () => {
        const write = deleteDoc(doc(adminDb(), 'invoices/INV-000001'))

        await assertFails(write)
    })

    it('can be voided with a reason', async () => {
        const write = updateDoc(doc(adminDb(), 'invoices/INV-000001'), { ...voiding(), amountPaid: 0 })

        await assertSucceeds(write)
    })

    it.each([
        ['without a reason', { voidReason: '' }],
        ['in someone else’s name', { voidedBy: 'other@example.com' }],
        ['with a made-up time', { voidedAt: new Date(2020, 1, 1) }],
    ])('cannot be voided %s', async (_case, overrides) => {
        const write = updateDoc(doc(adminDb(), 'invoices/INV-000001'), { ...voiding(overrides), amountPaid: 0 })

        await assertFails(write)
    })

    it('cannot be voided while a payment still counts', async () => {
        await seed({ 'invoices/INV-000001': invoice({ amountPaid: 400 }) })

        const write = updateDoc(doc(adminDb(), 'invoices/INV-000001'), voiding())

        await assertFails(write)
    })

    it('cannot be un-voided', async () => {
        await seed({ 'invoices/INV-000001': invoice({ voidedAt: new Date(), voidReason: 'x' }) })

        const write = updateDoc(doc(adminDb(), 'invoices/INV-000001'), { voidedAt: null })

        await assertFails(write)
    })
})

describe('receipts', () => {
    beforeEach(() => seed({ 'invoices/INV-000001': invoice() }))

    it('are accepted when the invoice’s paid amount goes up with them', async () => {
        const write = recordPayment(400)

        await assertSucceeds(write)
    })

    it('are rejected when the paid amount passes the invoice total', async () => {
        const write = recordPayment(1001, receipt({ amount: 1001 }))

        await assertFails(write)
    })

    it('are rejected on their own', async () => {
        const db = adminDb()
        const batch = writeBatch(db)
        batch.set(doc(db, 'counters/receipts'), { last: 1 })
        batch.set(doc(db, 'receipts/RCT-000001'), receipt())

        const write = batch.commit()

        await assertFails(write)
    })

    it('are rejected for a void invoice', async () => {
        await seed({ 'invoices/INV-000001': invoice({ voidedAt: new Date() }) })

        const write = recordPayment(400)

        await assertFails(write)
    })

    it('can be voided when the paid amount goes back down', async () => {
        await seed({ 'invoices/INV-000001': invoice({ amountPaid: 400 }), 'receipts/RCT-000001': receipt() })
        const db = adminDb()
        const batch = writeBatch(db)
        batch.update(doc(db, 'receipts/RCT-000001'), voiding())
        batch.update(doc(db, 'invoices/INV-000001'), { amountPaid: 0 })

        const write = batch.commit()

        await assertSucceeds(write)
    })

    it('cannot be voided while the invoice keeps the money', async () => {
        await seed({ 'invoices/INV-000001': invoice({ amountPaid: 400 }), 'receipts/RCT-000001': receipt() })

        const write = updateDoc(doc(adminDb(), 'receipts/RCT-000001'), voiding())

        await assertFails(write)
    })

    it.each([['amount', { amount: 1 }]])('cannot have the %s changed', async (_field, change) => {
        await seed({ 'receipts/RCT-000001': receipt() })

        const write = updateDoc(doc(adminDb(), 'receipts/RCT-000001'), change)

        await assertFails(write)
    })

    it('cannot be deleted', async () => {
        await seed({ 'receipts/RCT-000001': receipt() })

        const write = deleteDoc(doc(adminDb(), 'receipts/RCT-000001'))

        await assertFails(write)
    })
})

describe('invoices from the old engagements feature', () => {
    it('can take one payment over both halves', async () => {
        await seed({ 'invoices/old1': legacyInvoice(), 'invoices/old2': legacyInvoice({ type: 'final' }) })
        const db = adminDb()
        const batch = writeBatch(db)
        batch.set(doc(db, 'counters/receipts'), { last: 1 })
        batch.set(doc(db, 'receipts/RCT-000001'), receipt({ invoiceId: 'old1', amount: 1500 }))
        batch.update(doc(db, 'invoices/old1'), { amountPaid: 1000 })
        batch.update(doc(db, 'invoices/old2'), { amountPaid: 500 })

        const save = batch.commit()

        await assertSucceeds(save)
    })

    it('can still be paid', async () => {
        await seed({ 'invoices/old1': legacyInvoice() })

        const write = recordPayment(1000, receipt({ invoiceId: 'old1', amount: 1000 }))

        await assertSucceeds(write)
    })

    it('can be voided', async () => {
        await seed({ 'invoices/old1': legacyInvoice({ status: 'verified' }) })

        const write = updateDoc(doc(adminDb(), 'invoices/old1'), { ...voiding(), amountPaid: 0 })

        await assertSucceeds(write)
    })
})
