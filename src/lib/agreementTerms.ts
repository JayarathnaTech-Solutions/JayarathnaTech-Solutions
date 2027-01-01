import type { PaymentPlan } from '../types'

const schedules: Record<PaymentPlan, string> = {
    three: 'Deposit — 30% of the total project cost is due upon the signing of this Agreement, before project execution begins. This deposit is strictly non-refundable once project execution has commenced.\nSecond Payment — 30% of the total project cost is due upon the Client’s approval of the design, before development continues.\nBalance — the remaining 40% of the total project cost is due upon completion of the project, prior to final delivery and system sign-off.',
    two: 'Deposit — 50% of the total project cost is due upon the signing of this Agreement, before project execution begins. This deposit is strictly non-refundable once project execution has commenced.\nBalance — the remaining 50% of the total project cost is due upon completion of the project, prior to final delivery and system sign-off.',
    full: 'Full Payment — the total project cost is due in a single payment upon the signing of this Agreement, before project execution begins.',
}

/** The payment schedule printed in an agreement's financial terms. */
export const agreementPaymentSchedule = (plan: PaymentPlan): string => schedules[plan]
