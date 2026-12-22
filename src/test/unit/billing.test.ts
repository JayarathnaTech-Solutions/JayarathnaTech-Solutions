import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { getDocs, runTransaction } from 'firebase/firestore'
import { issueInvoice, loadBilling, recordPayment, voidInvoice, voidReceipt } from '../../lib/billing'
import { buildBillingContact, buildInvoice, buildReceipt } from '../support/factories'
import type { INewInvoice } from '../../types'

// Documents by path. doc() hands back the path, so the fake transaction can
// look up reads here and record what would be written.
let store: Record<string, Record<string, unknown>>
let written: Record<string, Record<string, unknown>>

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    doc: jest.fn((_db: unknown, collection: string, id: string) => `${collection}/${id}`),
    serverTimestamp: jest.fn(() => 'server time'),
    collection: jest.fn((_db: unknown, name: string) => name),
    getDocs: jest.fn(),
    runTransaction: jest.fn(),
}))

const newInvoice: INewInvoice = {
    billTo: buildBillingContact(),
    issueDate: '2026-12-23',
    dueDate: '2027-01-06',
    items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1000 }],
    currency: 'LKR',
    taxPercent: 10,
    notes: '',
}

const payment = { amount: 400, paymentDate: '2026-12-23', method: 'cash' } as const

// A Firestore document's data doesn't hold its own id.
const stored = (record: { id: string }): Record<string, unknown> => ({ ...record, id: undefined })

describe('billing', () => {
    beforeEach(() => {
        store = {}
        written = {}
        const save = (path: string, data: Record<string, unknown>) => {
            written[path] = data
        }
        const transaction = {
            get: async (path: string) => ({
                id: path.split('/')[1],
                exists: () => path in store,
                data: () => store[path],
            }),
            set: save,
            update: save,
        }
        jest.mocked(runTransaction).mockImplementation(((_db: unknown, run: (tx: unknown) => unknown) =>
            run(transaction)) as never)
    })

    it('starts numbering at one', async () => {
        await issueInvoice(newInvoice, 'admin@example.com')

        expect(written['counters/invoices']).toEqual({ last: 1 })
        expect(written['invoices/INV-000001']).toMatchObject({ number: 'INV-000001', total: 1100, amountPaid: 0 })
    })

    it('carries on from the last number', async () => {
        store['counters/invoices'] = { last: 41 }

        const number = await issueInvoice(newInvoice, 'admin@example.com')

        expect(number).toBe('INV-000042')
    })

    it('records a part payment and what is still owed', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 100 }))

        await recordPayment({ id: 'INV-000001', billTo: buildBillingContact() }, payment, 'admin@example.com')

        expect(written['invoices/INV-000001']).toEqual({ amountPaid: 500 })
        expect(written['receipts/RCT-000001']).toMatchObject({ amount: 400, balanceAfter: 500, invoiceTotal: 1000 })
    })

    // Someone else may have taken a payment while the form was open.
    it('checks the balance again when saving', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 700 }))

        const save = recordPayment({ id: 'INV-000001', billTo: buildBillingContact() }, payment, 'admin@example.com')

        await expect(save).rejects.toThrow('Only Rs. 300.00 is still owed on this invoice.')
        expect(written).toEqual({})
    })

    it('gives the money back to the balance when a receipt is voided', async () => {
        store['receipts/RCT-000001'] = stored(buildReceipt({ amount: 400 }))
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 1000 }))

        await voidReceipt('RCT-000001', 'Cheque bounced', 'admin@example.com')

        expect(written['invoices/INV-000001']).toEqual({ amountPaid: 600 })
        expect(written['receipts/RCT-000001']).toEqual({
            voidedAt: 'server time',
            voidedBy: 'admin@example.com',
            voidReason: 'Cheque bounced',
        })
    })

    it('never gives the money back twice', async () => {
        store['receipts/RCT-000001'] = stored(buildReceipt({ voidedAt: '2026-12-20T00:00:00.000Z' }))

        const save = voidReceipt('RCT-000001', 'Again', 'admin@example.com')

        await expect(save).rejects.toThrow('This receipt is already void.')
    })

    it('voids an unpaid invoice', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice())

        await voidInvoice('INV-000001', 'Wrong price', 'admin@example.com')

        expect(written['invoices/INV-000001']).toMatchObject({ voidReason: 'Wrong price', amountPaid: 0 })
    })

    it('refuses to void an invoice that still has a payment', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 400 }))

        const save = voidInvoice('INV-000001', 'Wrong price', 'admin@example.com')

        await expect(save).rejects.toThrow('Void this invoice’s receipts first.')
    })

    // It was paid without a receipt, so there is nothing to void first.
    it('voids a paid invoice from the old engagements feature', async () => {
        store['invoices/old1'] = { engagementId: 'eng1', type: 'advance', amount: 500, currency: 'LKR', status: 'verified' }

        await voidInvoice('old1', 'Refunded', 'admin@example.com')

        expect(written['invoices/old1']).toMatchObject({ amountPaid: 0 })
    })

    it('says so when the invoice no longer exists', async () => {
        const save = recordPayment({ id: 'INV-000009', billTo: buildBillingContact() }, payment, 'admin@example.com')

        await expect(save).rejects.toThrow('This invoice no longer exists.')
    })

    describe('loadBilling', () => {
        const legacy = { type: 'advance', amount: 500, currency: 'LKR', status: 'pending', customerId: 'customer1' }

        const storeCollections = (collections: Record<string, Record<string, object>>) =>
            jest.mocked(getDocs).mockImplementation((async (name: string) => ({
                docs: Object.entries(collections[name] ?? {}).map(([id, data]) => ({ id, data: () => data })),
            })) as never)

        it('leaves out unpaid invoices of deleted engagements', async () => {
            storeCollections({
                engagements: { kept: {} },
                invoices: { a: { ...legacy, engagementId: 'deleted' }, b: { ...legacy, engagementId: 'kept' } },
            })

            const { invoices } = await loadBilling()

            expect(invoices.map((invoice) => invoice.id)).toEqual(['b'])
        })

        it('keeps a paid one, with the customer’s name and the day it was paid', async () => {
            storeCollections({
                customers: { customer1: { name: 'Amaya' } },
                invoices: {
                    a: { ...legacy, engagementId: 'deleted', status: 'verified', verifiedAt: '2026-10-26T06:00:00.000Z' },
                },
            })

            const { invoices } = await loadBilling()

            expect(invoices[0]).toMatchObject({ amountPaid: 500, paidOn: '2026-10-26', billTo: { name: 'Amaya' } })
        })
    })
})
