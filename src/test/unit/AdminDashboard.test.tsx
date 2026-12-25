import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getCountFromServer, getDocs } from 'firebase/firestore'
import { Dashboard } from '../../admin/pages/Dashboard'
import { useAuth } from '../../admin/AuthContext'
import { buildBillingContact, buildInvoice, buildQuote, buildReceipt, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'
import { toDay } from '../../lib/invoices'
import type { StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

// The AI team section has its own tests (AdminAiTeam.test.tsx); here it stays loading.
jest.mock('../../lib/useAgentTeam', () => ({
    useAgentTeam: () => ({ jobs: null, limits: null, error: false, retry: () => {} }),
}))

// collection() and query() pass the collection name through, so the fakes
// below can answer each read from the matching list.
jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    collection: jest.fn((_db: unknown, name: string) => name),
    query: jest.fn((name: string) => name),
    getDocs: jest.fn(),
    getCountFromServer: jest.fn(),
}))

const mockedGetDocs = jest.mocked(getDocs)
const mockedGetCount = jest.mocked(getCountFromServer)

type Store = Record<string, { id: string }[]>

const ADMIN_ONLY = ['invoices', 'receipts', 'engagements', 'customers']

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

const storeCollections = (store: Store, { refused = [] as string[] } = {}) => {
    mockedGetDocs.mockImplementation(async (request) => {
        const name = request as unknown as string
        if (refused.includes(name)) throw new Error('permission-denied')
        return { docs: (store[name] ?? []).map(({ id, ...data }) => ({ id, data: () => data })) } as never
    })
    mockedGetCount.mockImplementation(
        async (request) => ({ data: () => ({ count: (store[request as unknown as string] ?? []).length }) }) as never,
    )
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

describe('Dashboard', () => {
    beforeEach(() => {
        mockedGetDocs.mockReset()
        mockedGetCount.mockReset()
    })

    it('shows admins the money received this month', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())

        renderDashboard()

        expect(await metric('Received this month')).toHaveTextContent('Rs. 50K')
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

        expect(await metric('Received this month')).toHaveTextContent('Rs. 700')
    })

    // Asking for a refused collection rejects the whole load and blanks the page.
    it('never reads invoices, receipts or customers for editors', async () => {
        signInAs('editor')
        storeCollections({ quotes: [buildQuote({ createdAt: today() })] }, { refused: ADMIN_ONLY })

        renderDashboard()

        expect(await metric('Quoted this month')).toHaveTextContent('Rs. 1K')
        expect(screen.queryByRole('heading', { name: 'Recent transactions' })).not.toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('narrows the payments to the search', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())
        const user = userEvent.setup()
        renderDashboard()
        const search = await screen.findByRole('searchbox', { name: 'Search transactions' })

        await user.type(search, 'ruwan')

        expect(screen.getByRole('row', { name: /INV-000002/ })).toBeInTheDocument()
        expect(screen.queryByRole('row', { name: /INV-000001/ })).not.toBeInTheDocument()
    })

    it('adds up the ticked payments', async () => {
        signInAs('admin')
        storeCollections(twoInvoices())
        const user = userEvent.setup()
        renderDashboard()
        const selectAll = await screen.findByRole('checkbox', { name: 'Select all transactions' })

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

        expect(await metric('Received this month')).toHaveTextContent('$750')
    })

    it('says so when there is nothing yet', async () => {
        signInAs('admin')
        storeCollections({})

        renderDashboard()

        expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
        expect(screen.getByText('No pending testimonials.')).toBeInTheDocument()
    })

    it('reports a failed load instead of showing it as an empty business', async () => {
        signInAs('admin')
        storeCollections({}, { refused: ['quotes'] })

        renderDashboard()

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load dashboard data')
    })
})
