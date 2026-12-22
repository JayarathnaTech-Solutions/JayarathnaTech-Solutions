import { calcGrandTotal, calcQuoteTotal, currencyPrefixes } from './quote'
import type {
    Currency,
    IBreakdownRow,
    IDashboardPayments,
    IDatedAmount,
    IMonthBucket,
    Invoice,
    InvoiceStatus,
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

const REFERENCE_LENGTH = 6

export const paymentStatusLabels: Record<InvoiceStatus, string> = {
    pending: 'Awaiting payment',
    proof_submitted: 'In review',
    verified: 'Paid',
}

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

const roundMoney = (amount: number) => Math.round(amount * 100) / 100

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

/** Verified payments, dated by when staff confirmed the money arrived. */
export const receivedAmounts = (invoices: Invoice[], currency: Currency): IDatedAmount[] =>
    invoices
        .filter((invoice) => invoice.currency === currency && invoice.status === 'verified')
        .map((invoice) => ({ date: invoice.verifiedAt ?? invoice.createdAt, amount: invoice.amount }))

export const buildSalesTrend = ({
    quotes,
    invoices,
    currency,
    months,
}: {
    quotes: Quote[]
    invoices: Invoice[] | null
    currency: Currency
    months: IMonthBucket[]
}): ISalesTrendPoint[] => {
    const quoted = totalsByMonth(quotedAmounts(quotes, currency), months)
    const received = invoices ? totalsByMonth(receivedAmounts(invoices, currency), months) : null

    return months.map((month, index) => ({ ...month, quoted: quoted[index], received: received ? received[index] : null }))
}

export const paymentBreakdown = (invoices: Invoice[], currency: Currency): IBreakdownRow[] => {
    const amountWith = (status: InvoiceStatus) =>
        sumAmounts(invoices.filter((invoice) => invoice.currency === currency && invoice.status === status))

    return [
        { label: 'Received', amount: amountWith('verified') },
        { label: 'In review', amount: amountWith('proof_submitted') },
        { label: 'Awaiting payment', amount: amountWith('pending') },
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

export const buildTransactions = ({ invoices, engagements, customers }: IDashboardPayments): ITransaction[] => {
    const engagementsById = new Map(engagements.map((engagement) => [engagement.id, engagement]))
    const customersById = new Map(customers.map((customer) => [customer.id, customer]))

    return [...invoices]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((invoice) => {
            const engagement = engagementsById.get(invoice.engagementId)

            return {
                id: invoice.id,
                reference: invoice.id.slice(0, REFERENCE_LENGTH).toUpperCase(),
                customer:
                    customersById.get(invoice.customerId)?.name || engagement?.customerEmail || 'Unknown customer',
                project: engagement?.title ?? 'Deleted engagement',
                engagementId: engagement?.id ?? null,
                type: invoice.type,
                status: invoice.status,
                date: invoice.createdAt,
                amount: invoice.amount,
                currency: invoice.currency,
            }
        })
}

export const filterTransactions = (transactions: ITransaction[], search: string): ITransaction[] => {
    const term = search.trim().toLowerCase()

    return transactions.filter((transaction) =>
        [transaction.reference, transaction.customer, transaction.project, paymentStatusLabels[transaction.status]].some(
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
