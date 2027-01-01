import type { Currency } from './currency'
import type { BankDetails } from './settings'

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected'
export type QuoteCurrency = Currency
/** How the client pays: three parts (30/30/40), two parts (50/50), or the full amount at once. */
export type QuotePaymentPlan = 'three' | 'two' | 'full'

export interface QuoteLineItem {
  description: string
  quantity: number
  unitPrice: number
}

export interface Quote {
  id: string
  clientName: string
  clientEmail: string
  lineItems: QuoteLineItem[]
  status: QuoteStatus
  currency: QuoteCurrency
  /** Internal buffer/contingency % and profit margin %, both rolled silently into the client-facing total — never shown to the client. */
  bufferPercent: number
  profitPercent: number
  paymentPlan: QuotePaymentPlan
  /** Whether the PDF prints the bank account from Settings. Only the choice is stored — the account itself is read live at export, so a changed account shows on the next PDF. */
  includeBankDetails: boolean
  /** Customer-facing requirements summary, optionally polished with AI from raw notes collected from the client. */
  customerRequirements?: string
  /** Set once the quote was turned into an invoice. */
  invoiceNumber?: string
  createdAt: string
}

/** The payment fields a saved quote may hold; `splitPayment` is the on/off switch older quotes were saved with. */
export interface IStoredPaymentPlan {
  paymentPlan?: string
  splitPayment?: boolean
}

/** One scheduled payment toward a quote's grand total, as printed on the quote. */
export interface IPaymentInstallment {
  label: string
  amount: number
}

/** Props for the react-pdf quote template; `bankDetails` is null when the bank account is left off the PDF. */
export interface IQuoteDocumentProps {
  quote: Quote
  bankDetails: BankDetails | null
}

/** Props for the bank-transfer block on the quote PDF. */
export interface IPaymentDetailsProps {
  bankDetails: BankDetails
  clientName: string
}
