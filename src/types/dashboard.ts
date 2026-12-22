import type { ContactMessage } from './contact'
import type { Currency } from './currency'
import type { Customer } from './customer'
import type { Engagement } from './engagement'
import type { Invoice, InvoiceStatus, InvoiceType } from './invoice'
import type { Project } from './project'
import type { Quote } from './quote'
import type { Testimonial } from './testimonial'

/** One calendar month on a dashboard chart, in local time. */
export interface IMonthBucket {
  /** `yyyy-mm`, the sort and lookup key. */
  key: string
  /** Short axis label, e.g. `Dec`. */
  label: string
  /** Full name for tooltips and screen readers, e.g. `December 2026`. */
  name: string
}

/** Anything that can be totalled per month: a payment, a quote, or a plain count of 1. */
export interface IDatedAmount {
  date: string
  amount: number
}

export interface ISalesTrendPoint extends IMonthBucket {
  quoted: number
  /** Null for staff without access to invoices. */
  received: number | null
}

export interface IBreakdownRow {
  label: string
  amount: number
}

/** An invoice joined with the engagement and customer it belongs to. */
export interface ITransaction {
  id: string
  reference: string
  customer: string
  project: string
  /** Null when the engagement was deleted and only its invoice remains. */
  engagementId: string | null
  type: InvoiceType
  status: InvoiceStatus
  date: string
  amount: number
  currency: Currency
}

/** Admin-only collections; the Firestore rules refuse them to every other role. */
export interface IDashboardPayments {
  invoices: Invoice[]
  engagements: Engagement[]
  customers: Customer[]
}

export interface IDashboardData {
  quotes: Quote[]
  projects: Project[]
  /** Messages inside the metric cards' month window. */
  messagesInWindow: ContactMessage[]
  recentMessages: ContactMessage[]
  unreadMessagesCount: number
  pendingTestimonials: Testimonial[]
  pendingTestimonialsCount: number
  payments: IDashboardPayments | null
}

/** One thing waiting on staff, with the page that deals with it. */
export interface IDashboardTask {
  label: string
  count: number
  to: string
}
