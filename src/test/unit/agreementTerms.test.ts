import { describe, expect, it } from '@jest/globals'
import { agreementPaymentSchedule } from '../../lib/agreementTerms'

describe('agreementPaymentSchedule', () => {
    it('asks for half on signing and half on completion when split', () => {
        const schedule = agreementPaymentSchedule(true)

        expect(schedule).toMatch(/^Deposit — 50% .*\nBalance — the remaining 50% /)
    })

    it('asks for one payment and names no percentage when not split', () => {
        const schedule = agreementPaymentSchedule(false)

        expect(schedule).toContain('single payment')
        expect(schedule).not.toContain('50%')
    })
})
