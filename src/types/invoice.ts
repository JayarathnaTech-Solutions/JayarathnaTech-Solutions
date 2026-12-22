import type { Currency } from './currency'
import type { Customer } from './customer'
import type { Quote } from './quote'

export type InvoiceStatus = 'due' | 'overdue' | 'partially_paid' | 'paid' | 'void'

export type ReceiptStatus = 'valid' | 'void'

export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'cheque'

/** Who a document is addressed to, copied onto it so later customer edits don't rewrite history. */
export interface IBillingContact {
  name: string
  company: string
  phone: string
  email: string
  address: string
}

export interface IInvoiceItem {
  /** The product or service; sales reports group by it. */
  name: string
  description: string
  quantity: number
  unitPrice: number
}

/** Set on an invoice or receipt that no longer counts. Never removed again. */
export interface IVoidable {
  voidedAt?: string
  voidReason?: string
}

export interface IInvoice extends IVoidable {
  /** The Firestore doc id: the number itself, except for old engagement invoices. */
  id: string
  number: string
  billTo: IBillingContact
  /** Calendar dates, `yyyy-mm-dd`. */
  issueDate: string
  /** Null for old engagement invoices, which had no due date. */
  dueDate: string | null
  items: IInvoiceItem[]
  currency: Currency
  taxPercent: number
  total: number
  amountPaid: number
  notes: string
  createdAt: string
  /** Only on old engagement invoices, which point at a customer instead of holding `billTo`. */
  engagementId?: string
  customerId?: string
  /** When an old engagement invoice was confirmed paid; it has no receipt. */
  paidOn?: string
}

export interface IReceipt extends IVoidable {
  id: string
  number: string
  invoiceId: string
  invoiceNumber: string
  invoiceTotal: number
  /** What was still owed on the invoice right after this payment. */
  balanceAfter: number
  receivedFrom: IBillingContact
  paymentDate: string
  method: PaymentMethod
  amount: number
  currency: Currency
  createdAt: string
}

export interface INewInvoice {
  billTo: IBillingContact
  issueDate: string
  dueDate: string
  items: IInvoiceItem[]
  currency: Currency
  taxPercent: number
  notes: string
}

export interface INewPayment {
  amount: number
  paymentDate: string
  method: PaymentMethod
}

export interface IInvoiceTotals {
  subtotal: number
  tax: number
  total: number
}

/** Everything the Accounts pages read. */
export interface IBilling {
  invoices: IInvoice[]
  receipts: IReceipt[]
}

/** What the invoice form can be filled in from. */
export interface IInvoiceSources {
  customers: Customer[]
  quotes: Quote[]
}

export interface ISalesReportFilter {
  /** Inclusive calendar dates, `yyyy-mm-dd`. */
  from: string
  to: string
  currency: Currency
}

export interface ISalesReportRow {
  key: string
  date: string
  number: string
  customer: string
  description: string
  quantity: number
  unitPrice: number
  amount: number
  /** Running total inside the group. */
  balance: number
}

export interface ISalesReportGroup {
  name: string
  rows: ISalesReportRow[]
  quantity: number
  amount: number
}

export interface ISalesReport extends ISalesReportFilter {
  groups: ISalesReportGroup[]
  quantity: number
  amount: number
}

/** The stamp across the middle of a printed invoice or receipt. */
export interface ISeal {
  text: string
  color: string
}
