import type { IPaymentInstallment, IStoredPaymentPlan, QuoteCurrency, QuoteLineItem, QuotePaymentPlan } from '../types'

export function lineItemTotal(item: QuoteLineItem): number {
    return item.quantity * item.unitPrice
}

export function calcQuoteTotal(lineItems: QuoteLineItem[]): number {
    return lineItems.reduce((sum, item) => sum + lineItemTotal(item), 0)
}

// Internal buffer/contingency and profit margin on top of the line-item
// subtotal. Both are rolled silently into the Grand Total on the client-facing
// PDF — never broken out as their own lines there, only visible in the admin
// quote form.
export function calcGrandTotal(subtotal: number, bufferPercent: number, profitPercent: number): number {
    return Math.round(subtotal * (1 + (bufferPercent + profitPercent) / 100) * 100) / 100
}

// Buffer/contingency and profit margin % are never shown as their own lines
// to the client — they're folded into each line item's displayed price so the
// printed rows sum cleanly to the Grand Total, the same way a normal
// marked-up price list would.
export const applyMarkup = (lineItems: QuoteLineItem[], bufferPercent: number, profitPercent: number): QuoteLineItem[] => {
    const multiplier = 1 + (bufferPercent + profitPercent) / 100
    return lineItems.map((item) => ({ ...item, unitPrice: item.unitPrice * multiplier }))
}

export function calcBufferAmount(subtotal: number, bufferPercent: number): number {
    return Math.round(subtotal * (bufferPercent / 100) * 100) / 100
}

export function calcProfitAmount(subtotal: number, profitPercent: number): number {
    return Math.round(subtotal * (profitPercent / 100) * 100) / 100
}

export const defaultPaymentPlan: QuotePaymentPlan = 'three'

// Older quotes only have the on/off split switch, and the oldest have neither
// field: they were printed 50/50, so they must keep printing that and never
// pick up the default of a new quote.
export const readPaymentPlan = ({ paymentPlan, splitPayment }: IStoredPaymentPlan): QuotePaymentPlan => {
    if (paymentPlan === 'three' || paymentPlan === 'two' || paymentPlan === 'full') return paymentPlan
    return splitPayment === false ? 'full' : 'two'
}

// Quotes print the company bank account unless the admin clears the tick;
// quotes saved before the option existed print it too.
export const defaultIncludeBankDetails = true

const calcShare = (total: number, percent: number): number => Math.round(total * percent) / 100

// The labels live here, not in the form or the PDF, so the admin preview and
// the printed quote can never disagree on the payment terms. The balance is
// what the earlier payments leave, not a rounded share of its own, so the
// payments always add back up to the total. A full payment has no
// installments: the Grand Total is the only amount due.
export const calcPaymentInstallments = (total: number, plan: QuotePaymentPlan): IPaymentInstallment[] => {
    if (plan === 'full') return []
    if (plan === 'two') {
        const deposit = calcShare(total, 50)
        return [
            { label: 'Deposit (50%) — Due at Project Start', amount: deposit },
            { label: 'Balance (50%) — Due on Completion', amount: calcShare(total - deposit, 100) },
        ]
    }
    const part = calcShare(total, 30)
    return [
        { label: 'Deposit (30%) — Due at Project Start', amount: part },
        { label: 'Second Payment (30%) — Due on Design Approval', amount: part },
        { label: 'Balance (40%) — Due on Completion', amount: calcShare(total - 2 * part, 100) },
    ]
}

export const currencyPrefixes: Record<QuoteCurrency, string> = {
    USD: '$',
    LKR: 'Rs. ',
}

export function formatCurrency(amount: number, currency: QuoteCurrency): string {
    return `${currencyPrefixes[currency]}${amount.toFixed(2)}`
}
