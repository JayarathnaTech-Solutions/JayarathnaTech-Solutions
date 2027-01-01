import { describe, expect, it } from '@jest/globals'
import { agreementPaymentSchedule } from '../../lib/agreementTerms'

describe('agreementPaymentSchedule', () => {
    it('asks for 30% on signing, 30% on design approval and 40% on completion in three parts', () => {
        const schedule = agreementPaymentSchedule('three')

        expect(schedule).toMatch(
            /^Deposit — 30% .*signing.*\nSecond Payment — 30% .*design.*\nBalance — the remaining 40% .*completion/,
        )
    })

    it('asks for half on signing and half on completion in two parts', () => {
        const schedule = agreementPaymentSchedule('two')

        expect(schedule).toMatch(/^Deposit — 50% .*\nBalance — the remaining 50% /)
    })

    it('asks for one payment and names no percentage when paid in full', () => {
        const schedule = agreementPaymentSchedule('full')

        expect(schedule).toContain('single payment')
        expect(schedule).not.toContain('%')
    })
})
