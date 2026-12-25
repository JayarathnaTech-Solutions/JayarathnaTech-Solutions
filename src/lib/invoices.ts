import { applyMarkup, formatCurrency } from './quote'
import type {
    Currency,
    IInvoice,
    IInvoiceItem,
    IInvoiceTotals,
    INewInvoice,
    InvoiceStatus,
    IPaymentAllocation,
    IReceipt,
    ISeal,
    PaymentMethod,
    Quote,
} from '../types'

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
    due: 'Due',
    overdue: 'Overdue',
    partially_paid: 'Part paid',
    paid: 'Paid',
    void: 'Void',
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
    cash: 'Cash',
    bank_transfer: 'Bank transfer',
    card: 'Card',
    cheque: 'Cheque',
}

const printedCurrencies: Record<Currency, string> = { LKR: 'Rs', USD: 'USD' }

const sealColors = { red: '#dc2626', green: '#15803d', amber: '#b45309' }

const invoiceSeals: Record<InvoiceStatus, ISeal> = {
    void: { text: 'VOID', color: sealColors.red },
    paid: { text: 'PAID', color: sealColors.green },
    partially_paid: { text: 'PART PAID', color: sealColors.amber },
    overdue: { text: 'OVERDUE', color: sealColors.red },
    due: { text: 'DUE', color: sealColors.amber },
}

export const roundMoney = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100

export const formatDocumentNumber = (prefix: string, sequence: number) => `${prefix}-${String(sequence).padStart(6, '0')}`

/** The local calendar day as `yyyy-mm-dd`, the format date inputs use. */
export const toDay = (date: Date) =>
    [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

export const addDays = (day: string, days: number) => {
    const [year, month, date] = day.split('-').map(Number)
    return toDay(new Date(year, month - 1, date + days))
}

/** `2026-12-07` as `07 Dec 2026`. Built from the parts, because `new Date(day)` is midnight UTC. */
export const formatDay = (day: string) => {
    const [year, month, date] = day.split('-').map(Number)
    return new Date(year, month - 1, date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** As printed on invoices and receipts: `35,000.00 Rs`. */
export const formatPrintedMoney = (amount: number, currency: Currency) =>
    `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${printedCurrencies[currency]}`

export const invoiceItemAmount = (item: IInvoiceItem) => roundMoney(item.quantity * item.unitPrice)

export const calcInvoiceTotals = (items: IInvoiceItem[], taxPercent: number): IInvoiceTotals => {
    const subtotal = roundMoney(items.reduce((sum, item) => sum + invoiceItemAmount(item), 0))
    const tax = roundMoney((subtotal * taxPercent) / 100)

    return { subtotal, tax, total: roundMoney(subtotal + tax) }
}

export const invoiceBalance = (invoice: IInvoice) => (invoice.voidedAt ? 0 : roundMoney(invoice.total - invoice.amountPaid))

export const invoiceStatus = (invoice: IInvoice, today: string): InvoiceStatus => {
    if (invoice.voidedAt) return 'void'
    if (invoiceBalance(invoice) <= 0) return 'paid'
    if (invoice.dueDate !== null && invoice.dueDate < today) return 'overdue'
    return invoice.amountPaid > 0 ? 'partially_paid' : 'due'
}

export const invoiceSeal = (invoice: IInvoice, today: string): ISeal => invoiceSeals[invoiceStatus(invoice, today)]

export const receiptSeal = (receipt: IReceipt): ISeal => {
    if (receipt.voidedAt) return invoiceSeals.void
    return receipt.balanceAfter <= 0 ? { ...invoiceSeals.paid, text: 'PAID IN FULL' } : invoiceSeals.partially_paid
}

/** Why a payment can't be recorded, or null when it can. */
export const findPaymentProblem = (invoice: IInvoice, amount: number): string | null => {
    if (invoice.voidedAt) return 'This invoice is void.'
    if (!(amount > 0)) return 'Enter an amount above zero.'

    const balance = invoiceBalance(invoice)
    if (balance <= 0) return 'This invoice is already paid.'
    return amount > balance ? `Only ${formatCurrency(balance, invoice.currency)} is still owed on this invoice.` : null
}

/** Invoices of deleted engagements stay in the database but never count, paid or not. */
export const dropAbandonedInvoices = (invoices: IInvoice[], engagementIds: ReadonlySet<string>) =>
    invoices.filter((invoice) => !invoice.engagementId || engagementIds.has(invoice.engagementId))

const sum = (amounts: number[]) => roundMoney(amounts.reduce((total, amount) => total + amount, 0))

const earliest = (dates: string[]) => dates.reduce((first, date) => (date < first ? date : first))

/** The halves of one old engagement as a single invoice for the full amount. */
export const joinInvoiceParts = (parts: IInvoice[]): IInvoice => {
    if (parts.length === 1) return parts[0]

    // "Advance payment" sorts before "Final payment".
    const sorted = [...parts].sort((a, b) => a.items[0].description.localeCompare(b.items[0].description))
    const [first] = sorted
    const total = sum(sorted.map((part) => part.total))

    return {
        ...first,
        issueDate: earliest(sorted.map((part) => part.issueDate)),
        createdAt: earliest(sorted.map((part) => part.createdAt)),
        items: [{ name: first.items[0].name, description: '', quantity: 1, unitPrice: total }],
        total,
        amountPaid: sum(sorted.map((part) => part.amountPaid)),
        paidWithoutReceipt: sum(sorted.map((part) => part.paidWithoutReceipt)),
        partIds: sorted.flatMap((part) => part.partIds),
    }
}

/**
 * The old engagements feature billed every project as two invoices, half each.
 * Void halves are joined separately, so they never add to one that counts.
 */
export const joinSplitInvoices = (invoices: IInvoice[]): IInvoice[] => {
    const groups = new Map<string, IInvoice[]>()
    invoices.forEach((invoice) => {
        const key = invoice.engagementId ? `${invoice.engagementId}/${invoice.voidedAt ? 'void' : 'open'}` : invoice.id
        groups.set(key, [...(groups.get(key) ?? []), invoice])
    })

    return [...groups.values()].map(joinInvoiceParts)
}

/**
 * Old payments were saved without a receipt. This lists them beside the real
 * ones, dated like their invoice: the only other date is when staff pressed
 * "verify", which could be months after the money arrived.
 */
export const oldPaymentReceipts = (invoices: IInvoice[]): IReceipt[] =>
    invoices
        .filter((invoice) => invoice.paidWithoutReceipt > 0)
        .map((invoice) => ({
            id: `old-${invoice.id}`,
            number: `RCT-${invoice.number}`,
            invoiceId: invoice.id,
            invoiceNumber: invoice.number,
            invoiceTotal: invoice.total,
            balanceAfter: roundMoney(invoice.total - invoice.paidWithoutReceipt),
            receivedFrom: invoice.billTo,
            paymentDate: invoice.issueDate,
            method: 'bank_transfer',
            amount: invoice.paidWithoutReceipt,
            currency: invoice.currency,
            createdAt: invoice.createdAt,
            allocations: [],
            hasDocument: false,
        }))

/** Fills the oldest unpaid part first. Normal invoices have one part. */
export const allocatePayment = (parts: IInvoice[], amount: number): IPaymentAllocation[] => {
    let left = amount

    return parts.flatMap((part) => {
        const share = roundMoney(Math.min(left, invoiceBalance(part)))
        left = roundMoney(left - share)
        return share > 0 ? [{ invoiceId: part.id, amount: share }] : []
    })
}

export const invoiceItemsFromQuote = (quote: Quote): IInvoiceItem[] =>
    applyMarkup(quote.lineItems, quote.bufferPercent, quote.profitPercent).map((item) => ({
        name: item.description,
        description: '',
        quantity: item.quantity,
        unitPrice: roundMoney(item.unitPrice),
    }))

/** Why an invoice can't be issued yet, or null when it can. */
export const findInvoiceProblem = (invoice: INewInvoice): string | null => {
    if (invoice.billTo.name.trim() === '') return 'Enter who the invoice is for.'
    if (invoice.issueDate === '' || invoice.dueDate === '') return 'Enter the invoice date and the due date.'
    if (invoice.dueDate < invoice.issueDate) return 'The due date can’t be before the invoice date.'
    if (invoice.items.some((item) => item.name.trim() === '')) return 'Give every item a name.'
    if (invoice.items.some((item) => !(item.quantity > 0) || !(item.unitPrice >= 0))) {
        return 'Every item needs a quantity above zero and a price.'
    }
    if (!(invoice.taxPercent >= 0)) return 'Tax can’t be below zero.'
    return calcInvoiceTotals(invoice.items, invoice.taxPercent).total > 0 ? null : 'The invoice total must be above zero.'
}

const sameText = (a: string, b: string) => a.trim() !== '' && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * An invoice this one may be repeating: same customer, same amount. Quotes
 * invoiced before they were linked to their invoice still look uninvoiced.
 */
export const findSameInvoice = (invoice: INewInvoice, invoices: IInvoice[]): IInvoice | undefined => {
    const { total } = calcInvoiceTotals(invoice.items, invoice.taxPercent)

    return invoices.find(
        (other) =>
            !other.voidedAt &&
            other.currency === invoice.currency &&
            other.total === total &&
            (sameText(other.billTo.name, invoice.billTo.name) || sameText(other.billTo.email, invoice.billTo.email)),
    )
}
