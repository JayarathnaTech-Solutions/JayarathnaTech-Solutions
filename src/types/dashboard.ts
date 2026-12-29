import type { Currency } from './currency'
import type { IExpense } from './expense'
import type { IBilling, InvoiceStatus } from './invoice'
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
  /** Expenses; null like `received`. */
  spent: number | null
  /** Received minus expenses, negative in a month that lost money. */
  left: number | null
}

export interface IBreakdownRow {
  label: string
  amount: number
}

/** An invoice as one row of the dashboard's list. */
export interface ITransaction {
  id: string
  reference: string
  customer: string
  /** What it is for, e.g. `Website + 2 more`. */
  summary: string
  status: InvoiceStatus
  date: string
  amount: number
  currency: Currency
}

export interface IDashboardData {
  quotes: Quote[]
  projects: Project[]
  pendingTestimonials: Testimonial[]
  pendingTestimonialsCount: number
  /** Null for staff who aren't admins; the Firestore rules refuse them these collections. */
  billing: IBilling | null
  /** Null like `billing`. */
  expenses: IExpense[] | null
}

/** One thing waiting on staff, with the page that deals with it. */
export interface IDashboardTask {
  label: string
  count: number
  to: string
}

/** One row of the dashboard's "This month" list. */
export interface IMonthFigure {
  label: string
  note: string
  /** Last month, then this month. */
  totals: number[]
  format?: (value: number) => string
}
