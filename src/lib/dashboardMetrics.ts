import { invoiceBalance, invoiceStatus, invoiceStatusLabels, roundMoney } from './invoices'
import { calcGrandTotal, calcQuoteTotal, currencyPrefixes } from './quote'
import type {
    Currency,
    IBreakdownRow,
    IBilling,
    IDatedAmount,
    IInvoice,
    IMonthBucket,
    ISalesTrendPoint,
    ITransaction,
    Quote,
    QuoteStatus,
} from '../types'

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

// An empty month still gets a stub, so a quiet month reads as "zero" and not
// as a missing bar; anything above zero starts well clear of that stub.
const EMPTY_BAR_HEIGHT = 8
const MIN_BAR_HEIGHT = 30
const MAX_BAR_HEIGHT = 95

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

const sumAmounts = (items: { amount: number }[]) => roundMoney(items.reduce((sum, item) => sum + item.amount, 0))

export const lastMonths = (now: Date, count: number): IMonthBucket[] =>
    Array.from({ length: count }, (_, index) => {
        // Day 1 on purpose: stepping back from the 31st would land on a day
        // that shorter months don't have and roll over into the wrong month.
        const month = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1)

        return {
            key: monthKey(month),
            label: month.toLocaleDateString('en-US', { month: 'short' }),
            name: month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        }
    })

export const totalsByMonth = (items: IDatedAmount[], months: IMonthBucket[]): number[] =>
    months.map((month) => sumAmounts(items.filter((item) => monthKey(new Date(item.date)) === month.key)))

/** Whole-percent change, or null when there was nothing to compare against. */
export const percentChange = (current: number, previous: number): number | null =>
    previous === 0 ? null : Math.round(((current - previous) / previous) * 100)

export const sparklineHeight = (value: number, max: number): number =>
    value <= 0 || max <= 0 ? EMPTY_BAR_HEIGHT : MIN_BAR_HEIGHT + (value / max) * (MAX_BAR_HEIGHT - MIN_BAR_HEIGHT)

/** Four even steps from zero to a round number at or above `max`. */
export const axisTicks = (max: number): number[] => {
    if (max <= 0) return [0]

    const magnitude = 10 ** Math.floor(Math.log10(max))
    const ceiling = [1, 2, 4, 5, 8, 10].map((step) => step * magnitude).find((step) => step >= max) ?? 10 * magnitude

    return [0, 1, 2, 3, 4].map((step) => (ceiling / 4) * step)
}

/** The currency most records use. Amounts in different currencies are never added together. */
export const mainCurrency = (records: { currency: Currency }[]): Currency => {
    const dollarCount = records.filter((record) => record.currency === 'USD').length

    return dollarCount > records.length - dollarCount ? 'USD' : 'LKR'
}

const quoteAmount = (quote: Quote) =>
    calcGrandTotal(calcQuoteTotal(quote.lineItems), quote.bufferPercent, quote.profitPercent)

/** Quotes that reached a client and are still alive, at the price the client sees. */
export const quotedAmounts = (quotes: Quote[], currency: Currency): IDatedAmount[] =>
    quotes
        .filter((quote) => quote.currency === currency && (quote.status === 'sent' || quote.status === 'accepted'))
        .map((quote) => ({ date: quote.createdAt, amount: quoteAmount(quote) }))

// Noon, because a bare date is read as midnight UTC, which is the day before
// in any timezone west of it.
const noonOf = (day: string) => `${day}T12:00:00`

/** Money that arrived, dated by the day it was paid. */
export const receivedAmounts = ({ invoices, receipts }: IBilling, currency: Currency): IDatedAmount[] => [
    ...receipts
        .filter((receipt) => receipt.currency === currency && !receipt.voidedAt)
        .map((receipt) => ({ date: noonOf(receipt.paymentDate), amount: receipt.amount })),
    // Old engagement invoices were confirmed paid without a receipt.
    ...invoices.flatMap((invoice) =>
        invoice.currency === currency && invoice.paidOn
            ? [{ date: noonOf(invoice.paidOn), amount: invoice.amountPaid }]
            : [],
    ),
]

export const buildSalesTrend = ({
    quotes,
    billing,
    currency,
    months,
}: {
    quotes: Quote[]
    billing: IBilling | null
    currency: Currency
    months: IMonthBucket[]
}): ISalesTrendPoint[] => {
    const quoted = totalsByMonth(quotedAmounts(quotes, currency), months)
    const received = billing ? totalsByMonth(receivedAmounts(billing, currency), months) : null

    return months.map((month, index) => ({ ...month, quoted: quoted[index], received: received ? received[index] : null }))
}

export const paymentBreakdown = (invoices: IInvoice[], currency: Currency, today: string): IBreakdownRow[] => {
    const counted = invoices.filter((invoice) => invoice.currency === currency && !invoice.voidedAt)
    const isOverdue = (invoice: IInvoice) => invoiceStatus(invoice, today) === 'overdue'
    const owed = (group: IInvoice[]) => sumAmounts(group.map((invoice) => ({ amount: invoiceBalance(invoice) })))

    return [
        { label: 'Received', amount: sumAmounts(counted.map((invoice) => ({ amount: invoice.amountPaid }))) },
        { label: 'Due', amount: owed(counted.filter((invoice) => !isOverdue(invoice))) },
        { label: 'Overdue', amount: owed(counted.filter(isOverdue)) },
    ]
}

export const quoteBreakdown = (quotes: Quote[], currency: Currency): IBreakdownRow[] => {
    const amountWith = (status: QuoteStatus) =>
        sumAmounts(
            quotes
                .filter((quote) => quote.currency === currency && quote.status === status)
                .map((quote) => ({ amount: quoteAmount(quote) })),
        )

    return [
        { label: 'Accepted', amount: amountWith('accepted') },
        { label: 'Sent', amount: amountWith('sent') },
        { label: 'Draft', amount: amountWith('draft') },
    ]
}

/** How many dates fall in each seven-day step back from now, oldest first. */
export const countPerWeek = (dates: string[], now: Date, weeks: number): number[] =>
    Array.from({ length: weeks }, (_, index) => {
        const weeksAgo = weeks - 1 - index

        return dates.filter((date) => Math.floor((now.getTime() - new Date(date).getTime()) / WEEK_MS) === weeksAgo).length
    })

const summarizeItems = ({ items: [first, ...others] }: IInvoice) =>
    others.length === 0 ? first.name : `${first.name} + ${others.length} more`

export const buildTransactions = (invoices: IInvoice[], today: string): ITransaction[] =>
    invoices.map((invoice) => ({
        id: invoice.id,
        reference: invoice.number,
        customer: invoice.billTo.name || 'Unknown customer',
        summary: summarizeItems(invoice),
        status: invoiceStatus(invoice, today),
        date: invoice.issueDate,
        amount: invoice.total,
        currency: invoice.currency,
    }))

export const filterTransactions = (transactions: ITransaction[], search: string): ITransaction[] => {
    const term = search.trim().toLowerCase()

    return transactions.filter((transaction) =>
        [transaction.reference, transaction.customer, transaction.summary, invoiceStatusLabels[transaction.status]].some(
            (field) => field.toLowerCase().includes(term),
        ),
    )
}

export const totalsByCurrency = (items: { currency: Currency; amount: number }[]) =>
    [...new Set(items.map((item) => item.currency))].map((currency) => ({
        currency,
        amount: sumAmounts(items.filter((item) => item.currency === currency)),
    }))

export const formatMoney = (amount: number, currency: Currency) =>
    `${currencyPrefixes[currency]}${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

/** For cards and axes, where a full figure doesn't fit. */
export const formatCompactMoney = (amount: number, currency: Currency) =>
    `${currencyPrefixes[currency]}${amount.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 })}`
