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

    it('marks the quote it came from as accepted and invoiced', async () => {
        await issueInvoice(newInvoice, 'admin@example.com', 'quote1')

        expect(written['quotes/quote1']).toEqual({ status: 'accepted', invoiceNumber: 'INV-000001' })
    })

    it('records a part payment and what is still owed', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 100 }))

        await recordPayment(buildInvoice(), payment, 'admin@example.com')

        expect(written['invoices/INV-000001']).toEqual({ amountPaid: 500 })
        expect(written['receipts/RCT-000001']).toMatchObject({ amount: 400, balanceAfter: 500, invoiceTotal: 1000 })
    })

    // Someone else may have taken a payment while the form was open.
    it('checks the balance again when saving', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 700 }))

        const save = recordPayment(buildInvoice(), payment, 'admin@example.com')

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

        await voidInvoice(buildInvoice(), 'Wrong price', 'admin@example.com')

        expect(written['invoices/INV-000001']).toMatchObject({ voidReason: 'Wrong price', amountPaid: 0 })
    })

    it('refuses to void an invoice that still has a payment', async () => {
        store['invoices/INV-000001'] = stored(buildInvoice({ amountPaid: 400 }))

        const save = voidInvoice(buildInvoice(), 'Wrong price', 'admin@example.com')

        await expect(save).rejects.toThrow('Void this invoice’s receipts first.')
    })

    // It was paid without a receipt, so there is nothing to void first.
    it('voids a paid invoice from the old engagements feature', async () => {
        store['invoices/old1'] = { engagementId: 'eng1', type: 'advance', amount: 500, currency: 'LKR', status: 'verified' }

        await voidInvoice(buildInvoice({ id: 'old1' }), 'Refunded', 'admin@example.com')

        expect(written['invoices/old1']).toMatchObject({ amountPaid: 0 })
    })

    describe('an old invoice split in two', () => {
        const half = { engagementId: 'eng1', amount: 500, currency: 'LKR', status: 'pending' }
        const joined = buildInvoice({ id: 'old1', partIds: ['old1', 'old2'] })

        it('spreads one payment over both halves', async () => {
            store['invoices/old1'] = { ...half, type: 'advance' }
            store['invoices/old2'] = { ...half, type: 'final' }

            await recordPayment(joined, { ...payment, amount: 700 }, 'admin@example.com')

            expect(written['invoices/old1']).toEqual({ amountPaid: 500 })
            expect(written['invoices/old2']).toEqual({ amountPaid: 200 })
            expect(written['receipts/RCT-000001']).toMatchObject({ invoiceId: 'old1', invoiceTotal: 1000, balanceAfter: 300 })
        })

        it('puts the money on the unpaid half', async () => {
            store['invoices/old1'] = { ...half, type: 'advance', status: 'verified' }
            store['invoices/old2'] = { ...half, type: 'final' }

            await recordPayment(joined, { ...payment, amount: 500 }, 'admin@example.com')

            expect(written['invoices/old1']).toBeUndefined()
            expect(written['receipts/RCT-000001']).toMatchObject({ invoiceId: 'old2', balanceAfter: 0 })
        })

        it('takes a voided payment back off both halves', async () => {
            store['invoices/old1'] = { ...half, type: 'advance', amountPaid: 500 }
            store['invoices/old2'] = { ...half, type: 'final', amountPaid: 200 }
            store['receipts/RCT-000001'] = stored(
                buildReceipt({
                    amount: 700,
                    allocations: [
                        { invoiceId: 'old1', amount: 500 },
                        { invoiceId: 'old2', amount: 200 },
                    ],
                }),
            )

            await voidReceipt('RCT-000001', 'Bounced', 'admin@example.com')

            expect(written['invoices/old1']).toEqual({ amountPaid: 0 })
            expect(written['invoices/old2']).toEqual({ amountPaid: 0 })
        })

        it('voids both halves together', async () => {
            store['invoices/old1'] = { ...half, type: 'advance', status: 'verified' }
            store['invoices/old2'] = { ...half, type: 'final', status: 'verified' }

            await voidInvoice(joined, 'Refunded', 'admin@example.com')

            expect(written['invoices/old1']).toMatchObject({ voidReason: 'Refunded', amountPaid: 0 })
            expect(written['invoices/old2']).toMatchObject({ voidReason: 'Refunded', amountPaid: 0 })
        })
    })

    it('says so when the invoice no longer exists', async () => {
        const save = recordPayment(buildInvoice({ id: 'INV-000009' }), payment, 'admin@example.com')

        await expect(save).rejects.toThrow('This invoice no longer exists.')
    })

    describe('loadBilling', () => {
        const legacy = { type: 'advance', amount: 500, currency: 'LKR', status: 'pending', customerId: 'customer1' }

        const storeCollections = (collections: Record<string, Record<string, object>>) =>
            jest.mocked(getDocs).mockImplementation((async (name: string) => ({
                docs: Object.entries(collections[name] ?? {}).map(([id, data]) => ({ id, data: () => data })),
            })) as never)

        it('leaves deleted engagements out, paid or not, with their payments', async () => {
            storeCollections({
                engagements: { kept: {} },
                invoices: {
                    a: { ...legacy, engagementId: 'deleted', status: 'verified' },
                    b: { ...legacy, engagementId: 'deleted' },
                    c: { ...legacy, engagementId: 'kept' },
                },
            })

            const { invoices, receipts } = await loadBilling()

            expect(invoices.map((invoice) => invoice.id)).toEqual(['c'])
            expect(receipts).toEqual([])
        })

        it('joins the two halves of an old project and lists their payment as a receipt', async () => {
            const paid = { ...legacy, engagementId: 'eng1', status: 'verified', createdAt: '2026-10-26T06:00:00.000Z' }
            storeCollections({
                customers: { customer1: { name: 'Amaya' } },
                engagements: { eng1: { title: 'Booking site' } },
                invoices: { a: paid, b: { ...paid, type: 'final', verifiedAt: '2026-12-20T06:00:00.000Z' } },
            })

            const { invoices, receipts } = await loadBilling()

            expect(invoices).toHaveLength(1)
            expect(invoices[0]).toMatchObject({ total: 1000, amountPaid: 1000, billTo: { name: 'Amaya' } })
            expect(invoices[0].items[0].name).toBe('Booking site')
            expect(receipts[0]).toMatchObject({ amount: 1000, paymentDate: '2026-10-26', receivedFrom: { name: 'Amaya' } })
        })
    })
})
