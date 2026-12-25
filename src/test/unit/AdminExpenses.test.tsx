import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { addDoc, deleteDoc, getDocs, updateDoc } from 'firebase/firestore'
import { useAuth } from '../../admin/AuthContext'
import { AdminExpenses } from '../../admin/pages/Expenses'
import { loadBilling } from '../../lib/billing'
import { toDay } from '../../lib/invoices'
import { buildExpense, buildReceipt, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/billing', () => ({
    ...jest.requireActual<typeof import('../../lib/billing')>('../../lib/billing'),
    loadBilling: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db: unknown, name: string) => name),
    doc: jest.fn((_db: unknown, ...path: string[]) => path.join('/')),
    query: jest.fn((name: string) => name),
    orderBy: jest.fn(),
    serverTimestamp: jest.fn(() => 'server-time'),
    getDocs: jest.fn(),
    addDoc: jest.fn(),
    updateDoc: jest.fn(),
    deleteDoc: jest.fn(),
}))

const TODAY = toDay(new Date())
const STAFF_EMAIL = 'admin@example.com'

const storeExpenses = (expenses = [buildExpense({ spentOn: TODAY })]) =>
    jest.mocked(getDocs).mockResolvedValue({
        docs: expenses.map(({ id, ...data }) => ({ id, data: () => data })),
    } as never)

const renderExpenses = () => renderAtRoute(<AdminExpenses />, '/admin/expenses')

const openNewExpense = async (user: ReturnType<typeof userEvent.setup>) => {
    renderExpenses()
    await user.click(await screen.findByRole('button', { name: 'New expense' }))
    return within(screen.getByRole('dialog'))
}

describe('AdminExpenses', () => {
    beforeEach(() => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin', email: STAFF_EMAIL }) })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [] })
        jest.mocked(addDoc).mockResolvedValue(undefined as never)
        jest.mocked(updateDoc).mockResolvedValue(undefined)
        jest.mocked(deleteDoc).mockResolvedValue(undefined)
        storeExpenses()
    })

    it('lists each expense of this month', async () => {
        renderExpenses()

        const row = await screen.findByRole('row', { name: /Domain renewal/ })
        expect(row).toHaveTextContent('Ticketing Platform')
        expect(row).toHaveTextContent('Hosting and domains')
        expect(row).toHaveTextContent('Rs. 4,500')
    })

    it('shows what is left after expenses', async () => {
        jest.mocked(loadBilling).mockResolvedValue({
            invoices: [],
            receipts: [buildReceipt({ amount: 10000, paymentDate: TODAY })],
        })

        renderExpenses()

        expect(await screen.findByRole('group', { name: 'Received' })).toHaveTextContent('Rs. 10,000')
        expect(screen.getByRole('group', { name: 'Expenses' })).toHaveTextContent('Rs. 4,500')
        expect(screen.getByRole('group', { name: 'Left' })).toHaveTextContent('Rs. 5,500')
    })

    it('shows only the expenses for one project, because payments are not kept per project', async () => {
        const user = userEvent.setup()
        storeExpenses([
            buildExpense({ id: 'a', spentOn: TODAY }),
            buildExpense({ id: 'b', title: 'Fonts', project: 'TravelSpot', spentOn: TODAY }),
        ])
        renderExpenses()
        await screen.findByRole('row', { name: /Fonts/ })

        await user.selectOptions(screen.getByLabelText('Project'), 'TravelSpot')

        expect(screen.getByRole('row', { name: /Fonts/ })).toBeInTheDocument()
        expect(screen.queryByRole('row', { name: /Domain renewal/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('group', { name: 'Left' })).not.toBeInTheDocument()
    })

    it('shows it is loading', () => {
        jest.mocked(getDocs).mockReturnValue(new Promise(() => {}) as never)

        renderExpenses()

        expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    })

    it('says when there is nothing in the period', async () => {
        storeExpenses([])

        renderExpenses()

        expect(await screen.findByText('No expenses in this period.')).toBeInTheDocument()
    })

    it.each([
        ['expenses', () => jest.mocked(getDocs).mockRejectedValue(new Error('permission-denied'))],
        ['payments', () => jest.mocked(loadBilling).mockRejectedValue(new Error('permission-denied'))],
    ])('reports %s that could not be loaded instead of wrong totals', async (_what, fail) => {
        fail()

        renderExpenses()

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load your accounts.')
        expect(screen.queryByRole('group', { name: 'Left' })).not.toBeInTheDocument()
    })

    it('adds an expense', async () => {
        const user = userEvent.setup()
        const form = await openNewExpense(user)
        await user.type(form.getByLabelText('What for'), ' Domain ')
        await user.type(form.getByLabelText('Project (optional)'), ' VisaQ Web ')
        await user.type(form.getByLabelText('Amount'), '4500.50')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(jest.mocked(addDoc).mock.calls).toEqual([['expenses', {
            title: 'Domain',
            project: 'VisaQ Web',
            category: 'hosting',
            amount: 4500.5,
            currency: 'LKR',
            spentOn: TODAY,
            createdBy: STAFF_EMAIL,
            createdAt: 'server-time',
        }]])
    })

    it('shows an expense saved with an older date', async () => {
        const user = userEvent.setup()
        const form = await openNewExpense(user)
        await user.type(form.getByLabelText('What for'), 'Old laptop')
        await user.type(form.getByLabelText('Amount'), '100')
        fireEvent.change(form.getByLabelText('Date'), { target: { value: '2026-01-05' } })
        storeExpenses([buildExpense({ title: 'Old laptop', spentOn: '2026-01-05' })])

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(await screen.findByRole('row', { name: /Old laptop/ })).toBeInTheDocument()
    })

    it('does not save without an amount', async () => {
        const user = userEvent.setup()
        const form = await openNewExpense(user)
        await user.type(form.getByLabelText('What for'), 'Domain')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(form.getByRole('alert')).toHaveTextContent('Enter an amount above zero.')
        expect(addDoc).not.toHaveBeenCalled()
    })

    it('corrects a saved expense without changing who added it', async () => {
        const user = userEvent.setup()
        renderExpenses()
        await user.click(await screen.findByRole('button', { name: 'Edit Domain renewal' }))
        await user.clear(screen.getByLabelText('Amount'))
        await user.type(screen.getByLabelText('Amount'), '5000')

        await user.click(screen.getByRole('button', { name: 'Save' }))

        expect(jest.mocked(updateDoc).mock.calls).toEqual([['expenses/expense1', {
            title: 'Domain renewal',
            project: 'Ticketing Platform',
            category: 'hosting',
            amount: 5000,
            currency: 'LKR',
            spentOn: TODAY,
        }]])
    })

    it('does not save twice while a save is running', async () => {
        const user = userEvent.setup()
        jest.mocked(updateDoc).mockReturnValue(new Promise(() => {}))
        renderExpenses()
        await user.click(await screen.findByRole('button', { name: 'Edit Domain renewal' }))

        await user.dblClick(screen.getByRole('button', { name: 'Save' }))

        expect(updateDoc).toHaveBeenCalledTimes(1)
    })

    it('keeps the form open when saving fails', async () => {
        const user = userEvent.setup()
        jest.mocked(updateDoc).mockRejectedValue(new Error('offline'))
        renderExpenses()
        await user.click(await screen.findByRole('button', { name: 'Edit Domain renewal' }))

        await user.click(screen.getByRole('button', { name: 'Save' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save.')
        expect(screen.getByLabelText('What for')).toHaveValue('Domain renewal')
    })

    it('deletes an expense only after asking', async () => {
        const user = userEvent.setup()
        renderExpenses()
        await user.click(await screen.findByRole('button', { name: 'Delete Domain renewal' }))
        expect(deleteDoc).not.toHaveBeenCalled()

        await user.click(screen.getByRole('button', { name: 'Delete' }))

        expect(jest.mocked(deleteDoc).mock.calls).toEqual([['expenses/expense1']])
    })

    it('says when an expense could not be deleted', async () => {
        const user = userEvent.setup()
        jest.mocked(deleteDoc).mockRejectedValue(new Error('offline'))
        renderExpenses()
        await user.click(await screen.findByRole('button', { name: 'Delete Domain renewal' }))

        await user.click(screen.getByRole('button', { name: 'Delete' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t delete the expense.')
    })
})

describe('AdminExpenses for the CEO', () => {
    it('lists expenses with nothing to add, edit or delete', async () => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'ceo' }) })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [] })
        storeExpenses()

        renderExpenses()

        expect(await screen.findByRole('row', { name: /Domain renewal/ })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /new expense|^edit|^delete/i })).not.toBeInTheDocument()
    })
})
