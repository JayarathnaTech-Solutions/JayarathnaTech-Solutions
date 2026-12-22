import { describe, expect, it } from '@jest/globals'
import {
    axisTicks,
    buildSalesTrend,
    buildTransactions,
    countPerWeek,
    filterTransactions,
    formatCompactMoney,
    lastMonths,
    mainCurrency,
    paymentBreakdown,
    percentChange,
    sparklineHeight,
    totalsByCurrency,
    totalsByMonth,
} from '../../lib/dashboardMetrics'
import { buildBillingContact, buildInvoice, buildQuote, buildReceipt } from '../support/factories'

const NOW = new Date(2026, 11, 22, 12)
const localDate = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).toISOString()

describe('lastMonths', () => {
    it('returns the months up to and including the current one, oldest first', () => {
        const months = lastMonths(NOW, 3)

        expect(months).toEqual([
            { key: '2026-10', label: 'Oct', name: 'October 2026' },
            { key: '2026-11', label: 'Nov', name: 'November 2026' },
            { key: '2026-12', label: 'Dec', name: 'December 2026' },
        ])
    })

    it('crosses a year boundary', () => {
        const months = lastMonths(new Date(2027, 0, 5), 2)

        expect(months.map((month) => month.key)).toEqual(['2026-12', '2027-01'])
    })

    // "One month before 31 March" is 31 February, which Date rolls into March.
    it('does not skip a short month when today is the 31st', () => {
        const months = lastMonths(new Date(2026, 2, 31), 2)

        expect(months.map((month) => month.key)).toEqual(['2026-02', '2026-03'])
    })
})

describe('totalsByMonth', () => {
    it('adds amounts into their month and leaves empty months at zero', () => {
        const months = lastMonths(NOW, 3)

        const totals = totalsByMonth(
            [
                { date: localDate(2026, 10, 1), amount: 100 },
                { date: localDate(2026, 12, 1), amount: 20 },
                { date: localDate(2026, 12, 31), amount: 5 },
            ],
            months,
        )

        expect(totals).toEqual([100, 0, 25])
    })

    it('ignores anything outside the window', () => {
        const totals = totalsByMonth([{ date: localDate(2025, 12, 1), amount: 100 }], lastMonths(NOW, 2))

        expect(totals).toEqual([0, 0])
    })
})

describe('percentChange', () => {
    it.each([
        [150, 100, 50],
        [50, 100, -50],
        [100, 100, 0],
        [0, 100, -100],
    ])('goes from the previous month to this one: %i after %i is %i%%', (current, previous, expected) => {
        const change = percentChange(current, previous)

        expect(change).toBe(expected)
    })

    it('has nothing to compare when the previous month was zero', () => {
        const change = percentChange(100, 0)

        expect(change).toBeNull()
    })
})

describe('sparklineHeight', () => {
    it.each([
        [100, 100, 95],
        [0, 100, 8],
        [0, 0, 8],
    ])('draws %i of a highest value of %i at %i%%', (value, max, expected) => {
        const height = sparklineHeight(value, max)

        expect(height).toBe(expected)
    })

    it('keeps a tiny value visibly taller than an empty month', () => {
        const height = sparklineHeight(1, 1_000_000)

        expect(height).toBeGreaterThanOrEqual(30)
    })
})

describe('mainCurrency', () => {
    it('picks the currency most quotes and invoices use', () => {
        const currency = mainCurrency([
            buildQuote({ currency: 'USD' }),
            buildInvoice({ currency: 'USD' }),
            buildInvoice({ currency: 'LKR' }),
        ])

        expect(currency).toBe('USD')
    })

    it('falls back to rupees with nothing to go on', () => {
        const currency = mainCurrency([])

        expect(currency).toBe('LKR')
    })
})

describe('buildSalesTrend', () => {
    it('counts a payment in the month it was paid, not the month it was billed', () => {
        const billing = {
            invoices: [buildInvoice({ issueDate: '2026-11-02', amountPaid: 500 })],
            receipts: [buildReceipt({ paymentDate: '2026-12-01', amount: 500 })],
        }

        const trend = buildSalesTrend({ quotes: [], billing, currency: 'LKR', months: lastMonths(NOW, 2) })

        expect(trend.map((point) => point.received)).toEqual([0, 500])
    })

    // Old engagement invoices were marked paid without a receipt.
    it('counts an old invoice that was confirmed paid', () => {
        const billing = { invoices: [buildInvoice({ amountPaid: 700, paidOn: '2026-12-03' })], receipts: [] }

        const [december] = buildSalesTrend({ quotes: [], billing, currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december.received).toBe(700)
    })

    it('leaves out unpaid invoices, void receipts, draft and rejected quotes, and other currencies', () => {
        const createdAt = localDate(2026, 12, 3)
        const quotes = [
            buildQuote({ status: 'draft', createdAt }),
            buildQuote({ status: 'rejected', createdAt }),
            buildQuote({ status: 'sent', currency: 'USD', createdAt }),
        ]
        const billing = {
            invoices: [buildInvoice()],
            receipts: [buildReceipt({ voidedAt: createdAt }), buildReceipt({ currency: 'USD' })],
        }

        const [december] = buildSalesTrend({ quotes, billing, currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december).toMatchObject({ quoted: 0, received: 0 })
    })

    it('uses the price the client sees, with buffer and profit included', () => {
        const quotes = [
            buildQuote({ status: 'accepted', bufferPercent: 10, profitPercent: 20, createdAt: localDate(2026, 12, 3) }),
        ]

        const [december] = buildSalesTrend({ quotes, billing: { invoices: [], receipts: [] }, currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december.quoted).toBe(1300)
    })

    it('has no received amount for staff without access to invoices', () => {
        const [december] = buildSalesTrend({ quotes: [], billing: null, currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december.received).toBeNull()
    })
})

describe('paymentBreakdown', () => {
    it('splits what was invoiced into received, due and overdue', () => {
        const rows = paymentBreakdown(
            [
                buildInvoice({ total: 300, amountPaid: 300 }),
                buildInvoice({ total: 200, amountPaid: 50, dueDate: '2026-12-22' }),
                buildInvoice({ total: 80, amountPaid: 30, dueDate: '2026-12-21' }),
                buildInvoice({ total: 999, voidedAt: '2026-12-20T06:00:00.000Z' }),
                buildInvoice({ total: 999, currency: 'USD' }),
            ],
            'LKR',
            '2026-12-22',
        )

        expect(rows).toEqual([
            { label: 'Received', amount: 380 },
            { label: 'Due', amount: 150 },
            { label: 'Overdue', amount: 50 },
        ])
    })
})

describe('buildTransactions', () => {
    it('shows who each invoice is for, what it is for and where it stands', () => {
        const [transaction] = buildTransactions(
            [
                buildInvoice({
                    billTo: buildBillingContact({ name: 'Amaya Perera' }),
                    items: [
                        { name: 'Booking site', description: '', quantity: 1, unitPrice: 900 },
                        { name: 'Hosting', description: '', quantity: 1, unitPrice: 100 },
                    ],
                    dueDate: '2026-12-21',
                }),
            ],
            '2026-12-22',
        )

        expect(transaction).toMatchObject({
            reference: 'INV-000001',
            customer: 'Amaya Perera',
            summary: 'Booking site + 1 more',
            status: 'overdue',
        })
    })

    it('says so when the customer is not known', () => {
        const [transaction] = buildTransactions([buildInvoice({ billTo: buildBillingContact({ name: '' }) })], '2026-12-22')

        expect(transaction.customer).toBe('Unknown customer')
    })
})

describe('filterTransactions', () => {
    const transactions = buildTransactions(
        [
            buildInvoice({ id: 'one', billTo: buildBillingContact({ name: 'Amaya' }) }),
            buildInvoice({
                id: 'two',
                number: 'INV-000002',
                billTo: buildBillingContact({ name: 'Ruwan' }),
                items: [{ name: 'Shop', description: '', quantity: 1, unitPrice: 1000 }],
                amountPaid: 1000,
            }),
        ],
        '2026-12-22',
    )

    it.each([
        ['ruwan', ['two']],
        ['  WEBSITE ', ['one']],
        ['000002', ['two']],
        ['paid', ['two']],
        ['', ['one', 'two']],
        ['nothing like this', []],
    ])('searching %p finds %p', (search, expected) => {
        const found = filterTransactions(transactions, search)

        expect(found.map((transaction) => transaction.id)).toEqual(expected)
    })
})

describe('totalsByCurrency', () => {
    it('never adds two currencies together', () => {
        const totals = totalsByCurrency([
            { currency: 'LKR', amount: 100 },
            { currency: 'USD', amount: 5 },
            { currency: 'LKR', amount: 50 },
        ])

        expect(totals).toEqual([
            { currency: 'LKR', amount: 150 },
            { currency: 'USD', amount: 5 },
        ])
    })
})

describe('countPerWeek', () => {
    it('counts back in seven-day steps from today, oldest first', () => {
        const counts = countPerWeek([localDate(2026, 12, 22), localDate(2026, 12, 17), localDate(2026, 12, 14), localDate(2026, 9, 1)], NOW, 3)

        expect(counts).toEqual([0, 1, 2])
    })
})

describe('formatCompactMoney', () => {
    it.each([
        [0, 'LKR', 'Rs. 0'],
        [950, 'USD', '$950'],
        [1_250_000, 'LKR', 'Rs. 1.25M'],
    ] as const)('shows %i %s as %s', (amount, currency, expected) => {
        const text = formatCompactMoney(amount, currency)

        expect(text).toBe(expected)
    })
})

describe('axisTicks', () => {
    it.each([
        [830, [0, 250, 500, 750, 1000]],
        [1000, [0, 250, 500, 750, 1000]],
        [1_100_000, [0, 500_000, 1_000_000, 1_500_000, 2_000_000]],
    ])('rounds a highest value of %i up to even steps', (max, expected) => {
        const ticks = axisTicks(max)

        expect(ticks).toEqual(expected)
    })

    it('has only a baseline when there is nothing to plot', () => {
        const ticks = axisTicks(0)

        expect(ticks).toEqual([0])
    })
})
