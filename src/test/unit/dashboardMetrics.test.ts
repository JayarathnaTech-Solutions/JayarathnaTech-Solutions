import { describe, expect, it } from '@jest/globals'
import {
    axisTicks,
    buildSalesTrend,
    buildTransactions,
    expenseAmounts,
    filterTransactions,
    formatAxisValue,
    formatSignedMoney,
    lastMonths,
    leftAmounts,
    mainCurrency,
    paymentBreakdown,
    percentChange,
    signedAxisTicks,
    totalsByCurrency,
    totalsByMonth,
} from '../../lib/dashboardMetrics'
import { buildBillingContact, buildExpense, buildInvoice, buildQuote, buildReceipt } from '../support/factories'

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

        const trend = buildSalesTrend({ quotes: [], billing, currency: 'LKR', months: lastMonths(NOW, 2), expenses: [] })

        expect(trend.map((point) => point.received)).toEqual([0, 500])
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

        const [december] = buildSalesTrend({ quotes, billing, expenses: [], currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december).toMatchObject({ quoted: 0, received: 0 })
    })

    it('uses the price the client sees, with buffer and profit included', () => {
        const quotes = [
            buildQuote({ status: 'accepted', bufferPercent: 10, profitPercent: 20, createdAt: localDate(2026, 12, 3) }),
        ]

        const [december] = buildSalesTrend({ quotes, billing: { invoices: [], receipts: [] }, expenses: [], currency: 'LKR', months: lastMonths(NOW, 1) })

        expect(december.quoted).toBe(1300)
    })

    it('has no received amount for staff without access to invoices', () => {
        const [december] = buildSalesTrend({ quotes: [], billing: null, expenses: null, currency: 'LKR', months: lastMonths(NOW, 1) })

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
            { label: 'Paid', amount: 380 },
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

describe('formatSignedMoney', () => {
    it.each([
        [-12_500, 'LKR', '−Rs. 12,500'],
        [-0, 'LKR', 'Rs. 0'],
        [12_345_678.5, 'LKR', 'Rs. 12,345,678.5'],
        [-750, 'USD', '−$750'],
    ] as const)('shows %d %s as %s', (amount, currency, expected) => {
        const text = formatSignedMoney(amount, currency)

        expect(text).toBe(expected)
    })
})

describe('formatAxisValue', () => {
    it.each([
        [0, '0'],
        [250_000, '250K'],
        [-50_000, '−50K'],
    ])('shows %i as %s', (value, expected) => {
        const text = formatAxisValue(value)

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

describe('percentChange after a loss', () => {
    it('has nothing to compare when the previous month was below zero', () => {
        const change = percentChange(100, -50)

        expect(change).toBeNull()
    })
})

describe('expenseAmounts', () => {
    it('dates each expense by the day it was spent, in one currency', () => {
        const expenses = [
            buildExpense({ amount: 40, spentOn: '2026-12-01' }),
            buildExpense({ amount: 9, currency: 'USD', spentOn: '2026-12-01' }),
        ]

        const amounts = expenseAmounts(expenses, 'LKR')

        expect(amounts).toEqual([{ date: '2026-12-01T12:00:00', amount: 40 }])
    })
})

describe('leftAmounts', () => {
    const billingOf = (...receipts: ReturnType<typeof buildReceipt>[]) => ({ invoices: [], receipts })
    const leftByMonth = (...args: Parameters<typeof leftAmounts>) => totalsByMonth(leftAmounts(...args), lastMonths(NOW, 2))

    it('takes expenses from the money received, month by month, on the first and last days', () => {
        const billing = billingOf(
            buildReceipt({ amount: 500, paymentDate: '2026-11-30' }),
            buildReceipt({ amount: 100, paymentDate: '2026-12-01' }),
        )
        const expenses = [
            buildExpense({ amount: 200, spentOn: '2026-11-01' }),
            buildExpense({ amount: 250, spentOn: '2026-12-31' }),
        ]

        const left = leftByMonth(billing, expenses, 'LKR')

        expect(left).toEqual([300, -150])
    })

    it.each([
        ['nothing at all', [], []],
        ['as much spent as received', [buildReceipt({ amount: 0.3, paymentDate: '2026-12-02' })], [0.1, 0.2]],
    ])('leaves a plain zero for %s', (_case, receipts, spent) => {
        const expenses = spent.map((amount) => buildExpense({ amount, spentOn: '2026-12-02' }))

        const left = leftByMonth(billingOf(...receipts), expenses, 'LKR')

        expect(left).toEqual([0, 0])
    })

    it('ignores void receipts and the other currency', () => {
        const billing = billingOf(
            buildReceipt({ amount: 500, paymentDate: '2026-12-02', voidedAt: '2026-12-03' }),
            buildReceipt({ amount: 70, currency: 'USD', paymentDate: '2026-12-02' }),
        )
        const expenses = [buildExpense({ amount: 30, currency: 'USD', spentOn: '2026-12-02' })]

        const left = leftByMonth(billing, expenses, 'LKR')

        expect(left).toEqual([0, 0])
    })
})

describe('buildSalesTrend with expenses', () => {
    const months = lastMonths(NOW, 1)

    it('shows what was spent and what is left', () => {
        const billing = { invoices: [], receipts: [buildReceipt({ amount: 100, paymentDate: '2026-12-02' })] }
        const expenses = [buildExpense({ amount: 160, spentOn: '2026-12-02' })]

        const [december] = buildSalesTrend({ quotes: [], billing, expenses, currency: 'LKR', months })

        expect(december).toMatchObject({ received: 100, spent: 160, left: -60 })
    })

    it('has no money figures for non-admins', () => {
        const [december] = buildSalesTrend({ quotes: [], billing: null, expenses: null, currency: 'LKR', months })

        expect(december).toMatchObject({ received: null, spent: null, left: null })
    })
})

describe('signedAxisTicks', () => {
    it.each([
        [0, 0, [0]],
        [0, 100, [0, 25, 50, 75, 100]],
        [-60, 100, [-100, -50, 0, 50, 100]],
        [-90, 0, [-100, -75, -50, -25, 0]],
        [20, 90, [0, 25, 50, 75, 100]],
        [-0.02, 0.01, [-0.02, -0.01, 0, 0.01]],
    ])('covers %d to %d in round steps through zero', (min, max, expected) => {
        const ticks = signedAxisTicks(min, max)

        expect(ticks).toEqual(expected)
    })
})
