export interface IAgreementInput {
  clientName: string
  clientAddress: string
  /** Only for clients who are individuals. */
  clientNic: string
  /** yyyy-mm-dd, or empty to leave it to be filled in by hand. */
  effectiveDate: string
  /** True: 50% deposit on signing and 50% on completion. False: everything on signing. */
  splitPayment: boolean
}

export interface IAgreement extends IAgreementInput {
  id: string
  /** The day it was last saved, printed under our signature so a later download still matches. */
  signedOn: string
  createdAt: string
}
