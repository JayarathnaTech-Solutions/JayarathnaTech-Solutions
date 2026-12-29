import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { onSnapshot } from 'firebase/firestore'
import { Dashboard } from '../../admin/pages/Dashboard'
import { useAuth } from '../../admin/AuthContext'
import { buildBillingContact, buildExpense, buildInvoice, buildQuote, buildReceipt, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'
import { toDay } from '../../lib/invoices'
import type { IExpense, StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

// The AI team section has its own tests (AdminAiTeam.test.tsx); here it stays loading.
jest.mock('../../lib/useAgentTeam', () => ({
    useAgentTeam: () => ({ jobs: null, limits: null, error: false, retry: () => {} }),
}))

// collection() and query() pass the collection name through, so the fake
// below can answer each listener from the matching list.
jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db: unknown, name: string) => name),
    query: jest.fn((name: string) => name),
    onSnapshot: jest.fn(),
}))

const mockedOnSnapshot = jest.mocked(onSnapshot)

type Store = Record<string, { id: string }[]>

const ADMIN_ONLY = ['invoices', 'receipts', 'engagements', 'customers', 'expenses']

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

// Keeps each listener, so a test can deliver a later change the way Firestore would.
let listeners: Record<string, (docs: Store[string]) => void> = {}

const storeCollections = (store: Store, { refused = [] as string[] } = {}) => {
    mockedOnSnapshot.mockImplementation(((name: string, _options: unknown, next: (snapshot: unknown) => void, fail: (error: Error) => void) => {
        const deliver = (items: Store[string]) => {
            const docs = items.map(({ id, ...data }) => ({ id, data: () => data }))
            next({ docs, empty: docs.length === 0, metadata: { fromCache: false } })
        }
        listeners[name] = deliver
        if (refused.includes(name)) fail(new Error('permission-denied'))
        else deliver(store[name] ?? [])
        return () => {}
    }) as never)
}

const today = () => new Date().toISOString()

const LONG_PAST = '2026-01-01'

const twoInvoices = (): Store => ({
    invoices: [
        buildInvoice({ total: 50000, amountPaid: 50000, createdAt: today() }),
        buildInvoice({
            id: 'INV-000002',
            number: 'INV-000002',
            billTo: buildBillingContact({ name: 'Ruwan' }),
            items: [{ name: 'Shop', description: '', quantity: 1, unitPrice: 20000 }],
            total: 20000,
            dueDate: LONG_PAST,
            createdAt: today(),
        }),
    ],
    receipts: [buildReceipt({ amount: 50000, paymentDate: toDay(new Date()) })],
})

const renderDashboard = () => renderAtRoute(<Dashboard />, '/admin')

const metric = async (name: string) => screen.findByRole('group', { name })

const thisMonth = () => toDay(new Date())

const lastMonthDay = () => {
    const now = new Date()
    return toDay(new Date(now.getFullYear(), now.getMonth() - 1, 1))
}

// A receipt only counts beside its invoice.
const money = (received: number, ...expenses: Partial<IExpense>[]): Store => ({
    invoices: [buildInvoice({ total: received, amountPaid: received })],
    receipts: [buildReceipt({ amount: received, paymentDate: thisMonth() })],
    expenses: expenses.map((expense, index) => buildExpense({ id: `expense${index}`, spentOn: thisMonth(), ...expense })),
})

const currentMonthBar = () => {
    const name = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    return screen.getByRole('button', { name: new RegExp(`^${name}:`) })
}

describe('Dashboard', () => {
    beforeEach(() => {
        mockedOnSnapshot.mockReset()
        listeners = {}
    })

    it('shows what is left after expenses with its working', async () => {
        signInAs('admin')
        storeCollections(money(420000, { amount: 150000 }))

        renderDashboard()

        const card = await metric('Left after expenses')
        expect(card).toHaveTextContent('Rs. 270,000')
        expect(card).toHaveTextContent('ReceivedRs. 420,000')
        expect(card).toHaveTextContent('Expenses−Rs. 150,000')
        expect(card).not.toHaveTextContent('are not included')
    })

    it('shows a losing month as a loss in the card and the chart', async () => {
        signInAs('admin')
        storeCollections(money(1000, { amount: 3500 }))

        renderDashboard()

        const card = await metric('Left after expenses')
        expect(card).toHaveTextContent('−Rs. 2,500')
        expect(card).toHaveTextContent('You spent more than you received.')
        expect(currentMonthBar()).toHaveAccessibleName(/left after expenses minus Rs\. 2,500/)
    })

    it('compares with last month as an amount', async () => {
        signInAs('admin')
        storeCollections({ expenses: [buildExpense({ amount: 40000, spentOn: lastMonthDay() })] })

        renderDashboard()

        const card = await metric('Left after expenses')
        expect(card).toHaveTextContent('Last month: −Rs. 40,000')
        expect(card).toHaveTextContent('No money received or spent yet this month.')
    })

    it('says when expenses in the other currency are left out', async () => {
        signInAs('admin')
        storeCollections(money(1000, { amount: 20, currency: 'USD' }))

        renderDashboard()

        expect(await metric('Left after expenses')).toHaveTextContent('USD expenses this month are not included.')
    })

    it('offers the currency switch when only expenses use the second currency', async () => {
        signInAs('admin')
        storeCollections(money(1000, { amount: 20, currency: 'USD' }))
        const user = userEvent.setup()
        renderDashboard()

        await user.click(await screen.findByRole('button', { name: 'USD' }))

        expect(await metric('Left after expenses')).toHaveTextContent('−$20')
    })

    it('goes back to the main currency when the last record in the chosen one goes', async () => {
        signInAs('admin')
        storeCollections(money(1000, { amount: 20, currency: 'USD' }))
        const user = userEvent.setup()
        renderDashboard()
        await user.click(await screen.findByRole('button', { name: 'USD' }))

        act(() => listeners.expenses([]))

        expect(await metric('Left after expenses')).toHaveTextContent('Rs. 1,000')
        expect(screen.queryByRole('button', { name: 'USD' })).not.toBeInTheDocument()
    })

    it('updates the card and the chart when an expense arrives', async () => {
        signInAs('admin')
        storeCollections(money(1000))
        renderDashboard()
        const card = await metric('Left after expenses')

        act(() => listeners.expenses([buildExpense({ amount: 400, spentOn: thisMonth() })]))

        expect(card).toHaveTextContent('Rs. 600')
        expect(currentMonthBar()).toHaveAccessibleName(/spent Rs\. 400, left after expenses Rs\. 600/)
    })

    it('shows a month\'s figures when its bar gets keyboard focus, until Escape', async () => {
        signInAs('admin')
        storeCollections(money(1000))
        const user = userEvent.setup()
        renderDashboard()
        await metric('Left after expenses')

        act(() => currentMonthBar().focus())
        const shown = screen.queryByText('Choose a month to see its figures.')
        await user.keyboard('{Escape}')

        expect(shown).not.toBeInTheDocument()
        expect(screen.getByText('Choose a month to see its figures.')).toBeInTheDocument()
    })

    it('keeps the search and the ticks through a live update', async () => {
        signInAs('admin')
        const store = twoInvoices()
        storeCollections(store)
        const user = userEvent.setup()
        renderDashboard()
        await user.type(await screen.findByRole('searchbox', { name: 'Search invoices' }), 'ruwan')
        await user.click(screen.getByRole('checkbox', { name: 'Select INV-000002' }))

        act(() => listeners.invoices([...store.invoices, buildInvoice({ id: 'INV-000003', number: 'INV-000003' })]))

        expect(screen.getByRole('searchbox', { name: 'Search invoices' })).toHaveValue('ruwan')
        expect(screen.getByText('1 selected, Rs. 20,000')).toBeInTheDocument()
    })

    it('shows that it is loading before the listeners answer', () => {
        signInAs('admin')
        mockedOnSnapshot.mockImplementation((() => () => {}) as never)

        renderDashboard()

        expect(screen.getByText('Loading the dashboard')).toBeInTheDocument()
        expect(screen.queryByRole('group', { name: 'Left after expenses' })).not.toBeInTheDocument()
    })

    it('lists each invoice with its customer, purpose and status', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())

        renderDashboard()

        const row = await screen.findByRole('row', { name: /INV-000002/ })
        expect(row).toHaveTextContent('Ruwan')
        expect(row).toHaveTextContent('Shop')
        expect(row).toHaveTextContent('Overdue')
        expect(row).toHaveTextContent('Rs. 20,000')
        expect(within(row).getByRole('link', { name: 'Open INV-000002' })).toHaveAttribute(
            'href',
            '/admin/invoices?search=INV-000002',
        )
    })

    it('leaves deleted engagements out of the money received', async () => {
        signInAs('admin')
        const old = { customerId: 'c', type: 'advance', amount: 900, currency: 'LKR', status: 'verified', createdAt: today() }
        const invoices = [
            { ...old, id: 'aaa111', engagementId: 'gone' },
            { ...old, id: 'bbb222', engagementId: 'kept', amount: 700 },
        ]
        storeCollections({
            engagements: [{ id: 'kept' }],
            invoices,
        })

        renderDashboard()

        expect(await metric('Left after expenses')).toHaveTextContent('Rs. 700')
    })

    // Asking for a refused collection rejects the whole load and blanks the page.
    it('never reads invoices, receipts or customers for editors', async () => {
        signInAs('editor')
        storeCollections({ quotes: [buildQuote({ createdAt: today() })] }, { refused: ADMIN_ONLY })

        renderDashboard()

        expect(await metric('Quoted this month')).toHaveTextContent('Rs. 1,000')
        expect(screen.queryByRole('heading', { name: 'Recent invoices' })).not.toBeInTheDocument()
        expect(screen.queryByRole('group', { name: 'Left after expenses' })).not.toBeInTheDocument()
        expect(screen.queryByText(/received|expense/i)).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /received|spent|left after/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'Open settings' })).not.toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('narrows the payments to the search', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())
        const user = userEvent.setup()
        renderDashboard()
        const search = await screen.findByRole('searchbox', { name: 'Search invoices' })

        await user.type(search, 'ruwan')

        expect(screen.getByRole('row', { name: /INV-000002/ })).toBeInTheDocument()
        expect(screen.queryByRole('row', { name: /INV-000001/ })).not.toBeInTheDocument()
    })

    it('adds up the ticked payments', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())
        const user = userEvent.setup()
        renderDashboard()
        const selectAll = await screen.findByRole('checkbox', { name: 'Select all invoices' })

        await user.click(selectAll)

        expect(screen.getByText('2 selected, Rs. 70,000')).toBeInTheDocument()
    })

    it('points admins to an overdue invoice', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())

        renderDashboard()

        expect(await screen.findByRole('link', { name: '1 invoice is overdue' })).toHaveAttribute(
            'href',
            '/admin/invoices?status=overdue',
        )
    })

    it('lets admins switch currency when both are in use', async () => {
        signInAs('admin')
        const store = twoInvoices()
        store.receipts.push(buildReceipt({ id: 'RCT-000002', amount: 750, currency: 'USD', paymentDate: toDay(new Date()) }))
        store.invoices.push(buildInvoice({ id: 'INV-000003', number: 'INV-000003', currency: 'USD', total: 750, amountPaid: 750 }))
        storeCollections(store)
        const user = userEvent.setup()
        renderDashboard()
        const dollars = await screen.findByRole('button', { name: 'USD' })

        await user.click(dollars)

        expect(await metric('Left after expenses')).toHaveTextContent('$750')
    })

    it('says so when there is nothing yet', async () => {
        signInAs('admin')
        storeCollections({})

        renderDashboard()

        expect(await screen.findByText('No invoices yet.')).toBeInTheDocument()
        expect(screen.getByText('No pending testimonials.')).toBeInTheDocument()
    })

    it('reports a failed load without figures, and recovers on Try again', async () => {
        signInAs('admin')
        storeCollections({}, { refused: ['quotes'] })
        const user = userEvent.setup()
        renderDashboard()
        const alert = await screen.findByRole('alert')
        const figures = screen.queryByRole('group', { name: 'Left after expenses' })
        storeCollections(twoInvoices())

        await user.click(within(alert).getByRole('button', { name: 'Try again' }))

        expect(figures).not.toBeInTheDocument()
        expect(await metric('Left after expenses')).toHaveTextContent('Rs. 50,000')
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
})
