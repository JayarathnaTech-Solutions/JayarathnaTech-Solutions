import { useState, type FormEvent } from 'react'
import { expenseCategoryLabels, findExpenseProblem } from '../../../lib/expenseReport'
import { saveExpense } from '../../../lib/expenses'
import { toDay } from '../../../lib/invoices'
import { FormFooter, SelectInput, TextInput } from './FormParts'
import { useSaving } from './useSaving'
import type { Currency, ExpenseCategory, IExpenseFormProps, IExpenseInput } from '../../../types'

const PROJECT_LIST_ID = 'expense-projects'

const startExpense = (): IExpenseInput => ({
    title: '',
    project: '',
    category: 'hosting',
    amount: 0,
    currency: 'LKR',
    spentOn: toDay(new Date()),
})

export const ExpenseForm = ({ expense, projects, staffEmail, onSaved, onCancel }: IExpenseFormProps) => {
    const [input, setInput] = useState<IExpenseInput>(() => expense ?? startExpense())
    // Kept as typed, so the box can be empty and "4500." survives until the next digit.
    const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
    const { saving, problem, setProblem, save } = useSaving()

    const change = (changes: Partial<IExpenseInput>) => setInput((current) => ({ ...current, ...changes }))

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        const entered = { ...input, amount: Number(amount) }
        const found = findExpenseProblem(entered)
        if (found) {
            setProblem(found)
            return
        }
        void save(async () => {
            await saveExpense(entered, staffEmail, expense?.id ?? null)
            onSaved(entered)
        })
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <TextInput
                id="expense-title"
                label="What for"
                value={input.title}
                onChange={(title) => change({ title })}
                placeholder="Domain renewal"
            />
            <TextInput
                id="expense-project"
                label="Project (optional)"
                value={input.project}
                onChange={(project) => change({ project })}
                listId={PROJECT_LIST_ID}
            />
            <datalist id={PROJECT_LIST_ID}>
                {projects.map((project) => (
                    <option key={project} value={project} />
                ))}
            </datalist>
            <SelectInput
                id="expense-category"
                label="Category"
                value={input.category}
                onChange={(category) => change({ category: category as ExpenseCategory })}
                options={Object.entries(expenseCategoryLabels).map(([value, label]) => ({ value, label }))}
            />
            <div className="grid grid-cols-2 gap-3">
                <TextInput id="expense-amount" label="Amount" type="number" value={amount} onChange={setAmount} />
                <SelectInput
                    id="expense-currency"
                    label="Currency"
                    value={input.currency}
                    onChange={(currency) => change({ currency: currency as Currency })}
                    options={[
                        { value: 'LKR', label: 'LKR' },
                        { value: 'USD', label: 'USD' },
                    ]}
                />
            </div>
            <TextInput
                id="expense-date"
                label="Date"
                type="date"
                value={input.spentOn}
                onChange={(spentOn) => change({ spentOn })}
            />
            <FormFooter problem={problem} saving={saving} submitLabel="Save" onCancel={onCancel} />
        </form>
    )
}
