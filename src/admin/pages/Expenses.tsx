import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { formatMoney, mainCurrency } from '../../lib/dashboardMetrics'
import { buildExpenseReport, expenseCategoryLabels, expenseProjects } from '../../lib/expenseReport'
import { deleteExpense } from '../../lib/expenses'
import { formatDay, toDay } from '../../lib/invoices'
import { adminCardClass, adminIconButtonClass, adminLabelClass, adminPrimaryButtonClass } from '../../lib/ui'
import { useBilling } from '../../lib/useBilling'
import { useExpenses } from '../../lib/useExpenses'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { SlidePanel } from '../../components/SlidePanel'
import { canChangeAccounts } from '../adminNav'
import { useAuth } from '../AuthContext'
import { BillingError, BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { ExpenseForm } from '../components/billing/ExpenseForm'
import { SelectInput, TextInput } from '../components/billing/FormParts'
import type { Currency, IExpense, IExpenseInput, IExpenseRowProps, IMoneyFigureProps } from '../../types'

const columns = [
    { label: 'Date' },
    { label: 'What for' },
    { label: 'Project' },
    { label: 'Category' },
    { label: 'Amount', align: 'right' },
] as const

const actionsColumn = { label: 'Actions', align: 'right' } as const

const startOfMonth = () => {
    const now = new Date()
    return toDay(new Date(now.getFullYear(), now.getMonth(), 1))
}

const MoneyFigure = ({ label, amount, currency }: IMoneyFigureProps) => (
    <div role="group" aria-label={label} className={`${adminCardClass} p-4`}>
        <p className={adminLabelClass}>{label}</p>
        <p className={`mt-1 text-xl font-semibold tabular-nums ${amount < 0 ? 'text-admin-danger' : 'text-white'}`}>
            {formatMoney(amount, currency)}
        </p>
    </div>
)

const ExpenseRow = ({ expense, canChange, onEdit, onDelete }: IExpenseRowProps) => (
    <BillingRow>
        <td className={`${cellClass} whitespace-nowrap`}>{formatDay(expense.spentOn)}</td>
        <td className={`${cellClass} max-w-64 truncate font-medium text-white`}>{expense.title}</td>
        <td className={`${cellClass} max-w-52 truncate`}>{expense.project || '—'}</td>
        <td className={`${cellClass} whitespace-nowrap`}>{expenseCategoryLabels[expense.category]}</td>
        <td className={`${cellClass} text-right font-medium whitespace-nowrap text-white tabular-nums`}>
            {formatMoney(expense.amount, expense.currency)}
        </td>
        {canChange && (
            <td className={`${cellClass} text-right whitespace-nowrap`}>
                <button
                    type="button"
                    aria-label={`Edit ${expense.title}`}
                    title="Edit"
                    onClick={onEdit}
                    className={adminIconButtonClass}
                >
                    <Pencil size={16} aria-hidden="true" />
                </button>
                <button
                    type="button"
                    aria-label={`Delete ${expense.title}`}
                    title="Delete"
                    onClick={onDelete}
                    className={adminIconButtonClass}
                >
                    <Trash2 size={16} aria-hidden="true" />
                </button>
            </td>
        )}
    </BillingRow>
)

export const AdminExpenses = () => {
    const { staff } = useAuth()
    const canChange = canChangeAccounts(staff.role)
    const { billing, error: billingError } = useBilling()
    const { expenses, error: expensesError, reload } = useExpenses()
    const [from, setFrom] = useState(startOfMonth)
    const [to, setTo] = useState(() => toDay(new Date()))
    const [chosenCurrency, setChosenCurrency] = useState<Currency | null>(null)
    const [project, setProject] = useState('')
    const [panel, setPanel] = useState<{ expense: IExpense | null } | null>(null)
    const [deleting, setDeleting] = useState<IExpense | null>(null)
    const [deleteFailed, setDeleteFailed] = useState(false)

    const error = billingError || expensesError
    const isLoaded = billing !== null && expenses !== null
    const receipts = billing?.receipts ?? []
    const projects = expenseProjects(expenses ?? [])
    const currency = chosenCurrency ?? mainCurrency([...receipts, ...(expenses ?? [])])
    const report = buildExpenseReport(expenses ?? [], receipts, { from, to, currency, project })

    // Widens what is shown to include it, or a saved expense would seem to vanish.
    const handleSaved = (saved: IExpenseInput) => {
        setPanel(null)
        setFrom((current) => (saved.spentOn < current ? saved.spentOn : current))
        setTo((current) => (saved.spentOn > current ? saved.spentOn : current))
        setChosenCurrency(saved.currency)
        setProject('')
        void reload()
    }

    const handleDelete = async (expense: IExpense) => {
        setDeleting(null)
        setDeleteFailed(false)
        try {
            await deleteExpense(expense.id)
            await reload()
        } catch {
            setDeleteFailed(true)
        }
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Expenses</h1>
                    <p className="mt-1 text-sm text-admin-body">What the company spends, on projects and on its own running costs.</p>
                </div>
                {canChange && (
                    <button type="button" onClick={() => setPanel({ expense: null })} className={adminPrimaryButtonClass}>
                        <Plus size={16} aria-hidden="true" />
                        New expense
                    </button>
                )}
            </div>

            <div className="grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <TextInput id="expenses-from" label="From" type="date" value={from} onChange={setFrom} />
                <TextInput id="expenses-to" label="To" type="date" value={to} onChange={setTo} />
                <SelectInput
                    id="expenses-currency"
                    label="Shown in"
                    value={currency}
                    onChange={(value) => setChosenCurrency(value as Currency)}
                    options={[
                        { value: 'LKR', label: 'LKR' },
                        { value: 'USD', label: 'USD' },
                    ]}
                />
                <SelectInput
                    id="expenses-project"
                    label="Project"
                    value={project}
                    onChange={setProject}
                    options={[{ value: '', label: 'All projects' }, ...projects.map((name) => ({ value: name, label: name }))]}
                />
            </div>

            {error && <BillingError />}
            {deleteFailed && (
                <p
                    role="alert"
                    className="rounded-xl border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
                >
                    Couldn’t delete the expense. Check your connection and try again.
                </p>
            )}
            {!error && !isLoaded && <BillingLoading />}
            {!error && isLoaded && (
                <>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {/* Payments aren't recorded per project, so what came in can't be shown for one. */}
                        {project === '' && <MoneyFigure label="Received" amount={report.received} currency={currency} />}
                        <MoneyFigure label="Expenses" amount={report.spent} currency={currency} />
                        {project === '' && <MoneyFigure label="Left" amount={report.left} currency={currency} />}
                    </div>
                    <BillingTable
                        label="Expenses"
                        columns={canChange ? [...columns, actionsColumn] : [...columns]}
                        isEmpty={report.expenses.length === 0}
                        emptyText={from > to ? 'The From date is after the To date.' : 'No expenses in this period.'}
                    >
                        {report.expenses.map((expense) => (
                            <ExpenseRow
                                key={expense.id}
                                expense={expense}
                                canChange={canChange}
                                onEdit={() => setPanel({ expense })}
                                onDelete={() => setDeleting(expense)}
                            />
                        ))}
                    </BillingTable>
                </>
            )}

            <SlidePanel
                open={panel !== null}
                title={panel?.expense ? 'Edit expense' : 'New expense'}
                onClose={() => setPanel(null)}
            >
                {panel && (
                    <ExpenseForm
                        expense={panel.expense}
                        projects={projects}
                        staffEmail={staff.email}
                        onSaved={handleSaved}
                        onCancel={() => setPanel(null)}
                    />
                )}
            </SlidePanel>
            <ConfirmDialog
                open={deleting !== null}
                title="Delete this expense?"
                message={deleting ? `${deleting.title}, ${formatMoney(deleting.amount, deleting.currency)}, will be removed for good.` : ''}
                onConfirm={() => deleting && void handleDelete(deleting)}
                onCancel={() => setDeleting(null)}
            />
        </div>
    )
}
