import type { IPaymentPlanOption, IStoredPaymentPlan, PaymentPlan } from '../types'

// Quotes and agreements offer the same plans, so an agreement can always be
// given the terms its quote was accepted with.
export const defaultPaymentPlan: PaymentPlan = 'three'

export const paymentPlanOptions: IPaymentPlanOption[] = [
    { value: 'three', label: '3 payments (30% / 30% / 40%)' },
    { value: 'two', label: '2 payments (50% / 50%)' },
    { value: 'full', label: 'Full payment' },
]

// Older quotes and agreements only have the on/off split switch, and the
// oldest quotes have neither field: they were printed 50/50, so they must keep
// printing that and never pick up the default of a new one.
export const readPaymentPlan = ({ paymentPlan, splitPayment }: IStoredPaymentPlan): PaymentPlan => {
    if (paymentPlan === 'three' || paymentPlan === 'two' || paymentPlan === 'full') return paymentPlan
    return splitPayment === false ? 'full' : 'two'
}
