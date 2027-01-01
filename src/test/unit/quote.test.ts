import { describe, expect, it } from '@jest/globals'
import {
    calcBufferAmount,
    calcGrandTotal,
    calcPaymentInstallments,
    calcProfitAmount,
    calcQuoteTotal,
    formatCurrency,
    lineItemTotal,
    readPaymentPlan,
} from '../../lib/quote'

describe('lineItemTotal', () => {
    it('multiplies quantity by unit price', () => {
        expect(lineItemTotal({ description: 'Design', quantity: 3, unitPrice: 25.5 })).toBe(76.5)
    })

    it('returns 0 when quantity is 0', () => {
        expect(lineItemTotal({ description: 'Free consult', quantity: 0, unitPrice: 100 })).toBe(0)
    })
})

describe('calcQuoteTotal', () => {
    it('sums quantity * unitPrice across all line items', () => {
        expect(
            calcQuoteTotal([
                { description: 'Web App Development', quantity: 1, unitPrice: 1500 },
                { description: 'UI/UX Design', quantity: 2, unitPrice: 400 },
            ]),
        ).toBe(2300)
    })

    it('returns 0 for an empty list', () => {
        expect(calcQuoteTotal([])).toBe(0)
    })

    it('handles fractional unit prices without drifting', () => {
        expect(
            calcQuoteTotal([
                { description: 'Hosting', quantity: 3, unitPrice: 9.99 },
                { description: 'Domain', quantity: 1, unitPrice: 12.5 },
            ]),
        ).toBeCloseTo(42.47, 2)
    })
})

describe('calcGrandTotal / calcBufferAmount / calcProfitAmount', () => {
    it('applies buffer and profit percent together on top of the subtotal', () => {
        expect(calcGrandTotal(1000, 10, 20)).toBe(1300)
        expect(calcBufferAmount(1000, 10)).toBe(100)
        expect(calcProfitAmount(1000, 20)).toBe(200)
    })

    it('is a no-op at 0% buffer and 0% profit', () => {
        expect(calcGrandTotal(1000, 0, 0)).toBe(1000)
        expect(calcBufferAmount(1000, 0)).toBe(0)
        expect(calcProfitAmount(1000, 0)).toBe(0)
    })

    it('subtotal + buffer + profit reconciles to the grand total', () => {
        const subtotal = 2300
        expect(subtotal + calcBufferAmount(subtotal, 10) + calcProfitAmount(subtotal, 15)).toBeCloseTo(
            calcGrandTotal(subtotal, 10, 15),
            2,
        )
    })

    it('supports profit margin alone with no buffer', () => {
        expect(calcGrandTotal(1000, 0, 25)).toBe(1250)
    })
})

describe('calcPaymentInstallments', () => {
    it('splits the total 30/30/40 when the client pays in three parts', () => {
        expect(calcPaymentInstallments(50000, 'three')).toEqual([
            { label: 'Deposit (30%) — Due at Project Start', amount: 15000 },
            { label: 'Second Payment (30%) — Due on Design Approval', amount: 15000 },
            { label: 'Balance (40%) — Due on Completion', amount: 20000 },
        ])
    })

    it('splits the total into a 50% deposit and a 50% balance when the client pays in two parts', () => {
        expect(calcPaymentInstallments(2300, 'two')).toEqual([
            { label: 'Deposit (50%) — Due at Project Start', amount: 1150 },
            { label: 'Balance (50%) — Due on Completion', amount: 1150 },
        ])
    })

    it('has no installments when the client pays the full amount at once', () => {
        expect(calcPaymentInstallments(2300, 'full')).toEqual([])
    })

    it.each(['two', 'three'] as const)('adds back up to the total with odd cents when paid in %s parts', (plan) => {
        const total = 100.01

        const installments = calcPaymentInstallments(total, plan)

        expect(installments.reduce((sum, installment) => sum + installment.amount, 0)).toBeCloseTo(total, 2)
    })

    it('returns zero-amount installments for a zero total', () => {
        expect(calcPaymentInstallments(0, 'three').map((installment) => installment.amount)).toEqual([0, 0, 0])
    })
})

describe('readPaymentPlan', () => {
    it('keeps the plan a quote was saved with', () => {
        expect(readPaymentPlan({ paymentPlan: 'three', splitPayment: false })).toBe('three')
    })

    it('reads a quote saved with the old split switch on as two parts', () => {
        expect(readPaymentPlan({ splitPayment: true })).toBe('two')
    })

    it('reads a quote saved with the old split switch off as a full payment', () => {
        expect(readPaymentPlan({ splitPayment: false })).toBe('full')
    })

    it('reads a quote saved before any payment option existed as two parts', () => {
        expect(readPaymentPlan({})).toBe('two')
    })

    it('reads an unknown plan as two parts', () => {
        expect(readPaymentPlan({ paymentPlan: 'weekly' })).toBe('two')
    })
})

describe('formatCurrency', () => {
    it('prefixes USD with a dollar sign', () => {
        expect(formatCurrency(1500, 'USD')).toBe('$1500.00')
    })

    it('prefixes LKR with Rs.', () => {
        expect(formatCurrency(2450, 'LKR')).toBe('Rs. 2450.00')
    })

    it('always shows two decimal places', () => {
        expect(formatCurrency(10, 'USD')).toBe('$10.00')
    })
})
