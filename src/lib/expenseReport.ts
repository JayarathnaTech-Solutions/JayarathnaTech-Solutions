import { roundMoney } from './invoices'
import type {
    ExpenseCategory,
    IExpense,
    IExpenseInput,
    IExpenseReport,
    IExpenseReportFilter,
    IReceipt,
} from '../types'

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
    hosting: 'Hosting and domains',
    software: 'Software and subscriptions',
    wages: 'Wages and freelancers',
    equipment: 'Equipment',
    marketing: 'Marketing',
    travel: 'Travel',
    other: 'Other',
}

// Projects are typed by hand, so "VisaQ Web" and "visaq web " are the same one.
const projectKey = (project: string) => project.trim().toLowerCase()

const sum = (amounts: number[]) => roundMoney(amounts.reduce((total, amount) => total + amount, 0))

/** What came in and went out in the dates, in one currency. Void receipts never count. */
export const buildExpenseReport = (
    expenses: IExpense[],
    receipts: IReceipt[],
    { from, to, currency, project }: IExpenseReportFilter,
): IExpenseReport => {
    const isInRange = (day: string) => day >= from && day <= to
    const shown = expenses
        .filter(
            (expense) =>
                expense.currency === currency &&
                isInRange(expense.spentOn) &&
                (project === '' || projectKey(expense.project) === projectKey(project)),
        )
        .sort((a, b) => b.spentOn.localeCompare(a.spentOn))
    const received = sum(
        receipts
            .filter((receipt) => !receipt.voidedAt && receipt.currency === currency && isInRange(receipt.paymentDate))
            .map((receipt) => receipt.amount),
    )
    const spent = sum(shown.map((expense) => expense.amount))

    return { expenses: shown, received, spent, left: roundMoney(received - spent) }
}

/** Every project money was spent on, once each, in alphabetical order. */
export const expenseProjects = (expenses: IExpense[]): string[] => {
    const names = new Map<string, string>()
    expenses.forEach(({ project }) => {
        const key = projectKey(project)
        if (key !== '' && !names.has(key)) names.set(key, project.trim())
    })

    return [...names.values()].sort((a, b) => a.localeCompare(b))
}

/** Why an expense can't be saved yet, or null when it can. */
export const findExpenseProblem = (input: IExpenseInput): string | null => {
    if (input.title.trim() === '') return 'Enter what the money was spent on.'
    if (!(input.amount > 0)) return 'Enter an amount above zero.'
    return input.spentOn === '' ? 'Enter the date.' : null
}
