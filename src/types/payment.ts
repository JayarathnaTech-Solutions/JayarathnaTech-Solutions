/** How the client pays: three parts (30/30/40), two parts (50/50), or the full amount at once. */
export type PaymentPlan = 'three' | 'two' | 'full'

/** The payment fields a saved quote or agreement may hold; `splitPayment` is the on/off switch older ones were saved with. */
export interface IStoredPaymentPlan {
  paymentPlan?: string
  splitPayment?: boolean
}

/** One payment plan as offered in a form. */
export interface IPaymentPlanOption {
  value: PaymentPlan
  label: string
}
