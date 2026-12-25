import { describe, expect, it } from '@jest/globals'
import {
    calcInvoiceTotals,
    dropAbandonedInvoices,
    findInvoiceProblem,
    findPaymentProblem,
    findSameInvoice,
    formatDay,
    formatDocumentNumber,
    invoiceItemsFromQuote,
    invoiceSeal,
    invoiceStatus,
    joinSplitInvoices,
    oldPaymentReceipts,
    receiptSeal,
    toDay,
} from '../../lib/invoices'
import { buildBillingContact, buildInvoice, buildQuote, buildReceipt } from '../support/factories'

const TODAY = '2026-12-23'

describe('formatDocumentNumber', () => {
    it.each([
        ['INV', 1, 'INV-000001'],
        ['RCT', 999999, 'RCT-999999'],
        ['INV', 1000000, 'INV-1000000'],
    ])('prints %s number %i as %s', (prefix, sequence, expected) => {
        const number = formatDocumentNumber(prefix, sequence)

        expect(number).toBe(expected)
    })
})

describe('calendar days', () => {
    // new Date('2026-12-07') is midnight UTC, which is the 6th in the Americas.
    it('prints the day that was picked, whatever the time zone', () => {
        const text = formatDay('2026-12-07')

        expect(text).toBe('07 Dec 2026')
    })

    it('reads a day off the local calendar', () => {
        const day = toDay(new Date(2026, 0, 5, 23, 59))

        expect(day).toBe('2026-01-05')
    })
})

describe('calcInvoiceTotals', () => {
    it('adds tax on top of the items', () => {
        const totals = calcInvoiceTotals(
            [
                { name: 'A', description: '', quantity: 2, unitPrice: 100 },
                { name: 'B', description: '', quantity: 1, unitPrice: 50 },
            ],
            18,
        )

        expect(totals).toEqual({ subtotal: 250, tax: 45, total: 295 })
    })

    it('rounds to cents so the lines and the total agree', () => {
        const totals = calcInvoiceTotals([{ name: 'A', description: '', quantity: 3, unitPrice: 33.335 }], 0)

        expect(totals).toEqual({ subtotal: 100.01, tax: 0, total: 100.01 })
    })
})

describe('invoiceStatus', () => {
    it.each([
        ['due', { dueDate: '2026-12-24' }],
        ['due', { dueDate: TODAY }],
        ['due', { dueDate: null }],
        ['overdue', { dueDate: '2026-12-22' }],
        ['partially_paid', { dueDate: '2026-12-24', amountPaid: 400 }],
        ['overdue', { dueDate: '2026-12-22', amountPaid: 400 }],
        ['paid', { dueDate: '2026-12-22', amountPaid: 1000 }],
        ['void', { dueDate: '2026-12-22', voidedAt: '2026-12-20T00:00:00.000Z' }],
    ] as const)('is %s for %p', (expected, overrides) => {
        const status = invoiceStatus(buildInvoice(overrides), TODAY)

        expect(status).toBe(expected)
    })
})

describe('seals', () => {
    it.each([
        ['VOID', { voidedAt: '2026-12-20T00:00:00.000Z' }],
        ['PAID', { amountPaid: 1000 }],
        ['PART PAID', { amountPaid: 400 }],
        ['OVERDUE', { dueDate: '2026-12-22' }],
        ['DUE', {}],
    ])('stamps an invoice %s for %p', (expected, overrides) => {
        const seal = invoiceSeal(buildInvoice(overrides), TODAY)

        expect(seal.text).toBe(expected)
    })

    it.each([
        ['VOID', { voidedAt: '2026-12-20T00:00:00.000Z' }],
        ['PAID IN FULL', { balanceAfter: 0 }],
        ['PART PAID', { balanceAfter: 10 }],
    ])('stamps a receipt %s for %p', (expected, overrides) => {
        const seal = receiptSeal(buildReceipt(overrides))

        expect(seal.text).toBe(expected)
    })
})

describe('findPaymentProblem', () => {
    it.each([1, 599.99, 600])('accepts %d against a balance of 600', (amount) => {
        const problem = findPaymentProblem(buildInvoice({ amountPaid: 400 }), amount)

        expect(problem).toBeNull()
    })

    it.each([0, -5, NaN])('rejects %d', (amount) => {
        const problem = findPaymentProblem(buildInvoice(), amount)

        expect(problem).toBe('Enter an amount above zero.')
    })

    it('rejects more than is still owed', () => {
        const problem = findPaymentProblem(buildInvoice({ amountPaid: 400 }), 600.01)

        expect(problem).toBe('Only Rs. 600.00 is still owed on this invoice.')
    })

    it('rejects a payment on a void invoice', () => {
        const problem = findPaymentProblem(buildInvoice({ voidedAt: '2026-12-20T00:00:00.000Z' }), 10)

        expect(problem).toBe('This invoice is void.')
    })
})

describe('dropAbandonedInvoices', () => {
    const old = { engagementId: 'eng1', dueDate: null }

    it.each([
        ['unpaid', buildInvoice(old)],
        ['paid', buildInvoice({ ...old, amountPaid: 1000 })],
    ])('drops an %s invoice whose engagement was deleted', (_case, invoice) => {
        const kept = dropAbandonedInvoices([invoice], new Set())

        expect(kept).toEqual([])
    })

    it.each([
        ['an engagement that still exists', buildInvoice(old), new Set(['eng1'])],
        ['an invoice that never had one', buildInvoice(), new Set<string>()],
    ])('keeps %s', (_case, invoice, engagementIds) => {
        const kept = dropAbandonedInvoices([invoice], engagementIds)

        expect(kept).toEqual([invoice])
    })
})

describe('joinSplitInvoices', () => {
    const half = (id: string, description: string, overrides = {}) =>
        buildInvoice({
            id,
            number: id.toUpperCase(),
            engagementId: 'eng1',
            items: [{ name: 'Booking site', description, quantity: 1, unitPrice: 22500 }],
            total: 22500,
            ...overrides,
        })

    it('makes one invoice with the full total out of an advance and a final payment', () => {
        const paid = { amountPaid: 22500, paidWithoutReceipt: 22500 }

        const joined = joinSplitInvoices([
            half('bbb', 'Final payment', { ...paid, issueDate: '2026-12-03' }),
            half('aaa', 'Advance payment', { ...paid, issueDate: '2026-12-02' }),
        ])

        expect(joined).toHaveLength(1)
        expect(joined[0]).toMatchObject({
            number: 'AAA',
            issueDate: '2026-12-02',
            items: [{ name: 'Booking site', description: '', quantity: 1, unitPrice: 45000 }],
            total: 45000,
            amountPaid: 45000,
            paidWithoutReceipt: 45000,
            partIds: ['aaa', 'bbb'],
        })
    })

    it('is part paid while only the advance has arrived', () => {
        const [joined] = joinSplitInvoices([half('aaa', 'Advance payment', { amountPaid: 22500 }), half('bbb', 'Final payment')])

        expect(invoiceStatus(joined, TODAY)).toBe('partially_paid')
    })

    it('does not add a void half to one that still counts', () => {
        const joined = joinSplitInvoices([
            half('aaa', 'Advance payment'),
            half('bbb', 'Final payment', { voidedAt: '2026-12-20T00:00:00.000Z' }),
        ])

        expect(joined.map((invoice) => invoice.total)).toEqual([22500, 22500])
    })

    it('leaves separate engagements and normal invoices alone', () => {
        const invoices = [half('aaa', 'Advance payment'), half('ccc', 'Advance payment', { engagementId: 'eng2' }), buildInvoice()]

        const joined = joinSplitInvoices(invoices)

        expect(joined).toEqual(invoices)
    })
})

describe('oldPaymentReceipts', () => {
    // The day staff pressed "verify" could be months after the money came in.
    it('gives an old payment a receipt dated like its invoice', () => {
        const receipts = oldPaymentReceipts([
            buildInvoice({ number: 'AAA', issueDate: '2026-10-26', total: 1000, amountPaid: 600, paidWithoutReceipt: 600 }),
        ])

        expect(receipts).toHaveLength(1)
        expect(receipts[0]).toMatchObject({
            number: 'RCT-AAA',
            invoiceNumber: 'AAA',
            paymentDate: '2026-10-26',
            amount: 600,
            balanceAfter: 400,
            hasDocument: false,
        })
    })

    it('makes none for an invoice paid the normal way', () => {
        const receipts = oldPaymentReceipts([buildInvoice({ amountPaid: 1000 })])

        expect(receipts).toEqual([])
    })
})

describe('invoiceItemsFromQuote', () => {
    it('charges the price the client saw, with the internal margin folded in', () => {
        const items = invoiceItemsFromQuote(
            buildQuote({
                lineItems: [{ description: 'Website', quantity: 2, unitPrice: 100 }],
                bufferPercent: 10,
                profitPercent: 15,
            }),
        )

        expect(items).toEqual([{ name: 'Website', description: '', quantity: 2, unitPrice: 125 }])
    })
})

describe('findInvoiceProblem', () => {
    const item = { name: 'Website', description: '', quantity: 1, unitPrice: 1000 }
    const draft = {
        billTo: buildBillingContact(),
        issueDate: TODAY,
        dueDate: TODAY,
        items: [item],
        currency: 'LKR',
        taxPercent: 0,
        notes: '',
    } as const

    it('accepts a complete invoice, due the same day', () => {
        const problem = findInvoiceProblem({ ...draft, items: [item] })

        expect(problem).toBeNull()
    })

    it.each([
        ['no customer', { billTo: buildBillingContact({ name: ' ' }) }, 'Enter who the invoice is for.'],
        ['no due date', { dueDate: '' }, 'Enter the invoice date and the due date.'],
        ['a due date in the past', { dueDate: '2026-12-22' }, 'The due date can’t be before the invoice date.'],
        ['an unnamed item', { items: [{ ...item, name: '' }] }, 'Give every item a name.'],
        ['a zero quantity', { items: [{ ...item, quantity: 0 }] }, 'Every item needs a quantity above zero and a price.'],
        ['a missing price', { items: [{ ...item, unitPrice: NaN }] }, 'Every item needs a quantity above zero and a price.'],
        ['a total of zero', { items: [{ ...item, unitPrice: 0 }] }, 'The invoice total must be above zero.'],
        ['negative tax', { taxPercent: -1 }, 'Tax can’t be below zero.'],
    ])('stops an invoice with %s', (_case, overrides, expected) => {
        const problem = findInvoiceProblem({ ...draft, items: [item], ...overrides })

        expect(problem).toBe(expected)
    })
})

describe('findSameInvoice', () => {
    const newInvoice = {
        billTo: buildBillingContact({ name: 'Amaya', email: 'amaya@example.com' }),
        issueDate: TODAY,
        dueDate: TODAY,
        items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1000 }],
        currency: 'LKR' as const,
        taxPercent: 0,
        notes: '',
    }

    it.each([
        ['name, however it was typed', { name: ' AMAYA ', email: '' }],
        ['email', { name: 'Amaya Perera', email: 'Amaya@example.com' }],
    ])('finds one for the same amount by %s', (_by, contact) => {
        const existing = buildInvoice({ billTo: buildBillingContact(contact) })

        expect(findSameInvoice(newInvoice, [existing])).toBe(existing)
    })

    it.each([
        ['another customer', { billTo: buildBillingContact({ name: 'Nimal', email: 'nimal@example.com' }) }],
        ['two customers without an email', { billTo: buildBillingContact({ name: 'Nimal', email: '' }) }],
        ['another amount', { billTo: newInvoice.billTo, total: 999 }],
        ['another currency', { billTo: newInvoice.billTo, currency: 'USD' as const }],
        ['a void invoice', { billTo: newInvoice.billTo, voidedAt: '2026-12-01T00:00:00.000Z' }],
    ])('ignores %s', (_what, overrides) => {
        expect(findSameInvoice(newInvoice, [buildInvoice(overrides)])).toBeUndefined()
    })
})
