import { describe, expect, it } from '@jest/globals'
import { readPaymentPlan } from '../../lib/paymentPlan'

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
