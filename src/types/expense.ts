import type { Currency } from './currency'

export type ExpenseCategory = 'hosting' | 'software' | 'wages' | 'equipment' | 'marketing' | 'travel' | 'other'

export interface IExpenseInput {
  /** What the money was spent on. */
  title: string
  /** The project's name as typed, or empty for the company's own running costs. */
  project: string
  category: ExpenseCategory
  amount: number
  currency: Currency
  /** Calendar date, `yyyy-mm-dd`. */
  spentOn: string
}

export interface IExpense extends IExpenseInput {
  id: string
  createdAt: string
}

export interface IExpenseReportFilter {
  /** Inclusive calendar dates, `yyyy-mm-dd`. */
  from: string
  to: string
  currency: Currency
  /** Empty for every project. */
  project: string
}

export interface IExpenseReport {
  /** Newest first. */
  expenses: IExpense[]
  received: number
  spent: number
  /** Received minus spent; below zero when more went out than came in. */
  left: number
}

export interface IExpenseFormProps {
  /** Null to add a new one. */
  expense: IExpense | null
  /** Names used before, offered while typing. */
  projects: string[]
  staffEmail: string
  onSaved: (saved: IExpenseInput) => void
  onCancel: () => void
}

export interface IExpenseRowProps {
  canChange: boolean
  expense: IExpense
  onEdit: () => void
  onDelete: () => void
}

export interface IMoneyFigureProps {
  label: string
  amount: number
  currency: Currency
}
