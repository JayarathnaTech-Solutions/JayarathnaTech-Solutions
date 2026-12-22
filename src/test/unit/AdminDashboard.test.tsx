import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getCountFromServer, getDocs } from 'firebase/firestore'
import { Dashboard } from '../../admin/pages/Dashboard'
import { useAuth } from '../../admin/AuthContext'
import { buildCustomer, buildEngagement, buildInvoice, buildQuote, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'
import type { StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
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

const ADMIN_ONLY = ['invoices', 'engagements', 'customers']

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

const twoPayments = (): Store => ({
    invoices: [
        buildInvoice({ id: 'aaa111', amount: 50000, status: 'verified', createdAt: today(), verifiedAt: today() }),
        buildInvoice({ id: 'bbb222', engagementId: 'eng2', customerId: 'customer2', amount: 20000, status: 'proof_submitted', createdAt: today() }),
    ],
    engagements: [buildEngagement({ title: 'Booking site' }), buildEngagement({ id: 'eng2', title: 'Shop' })],
    customers: [buildCustomer({ name: 'Amaya' }), buildCustomer({ id: 'customer2', name: 'Ruwan' })],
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
        storeCollections(twoPayments())

        renderDashboard()

        expect(await metric('Received this month')).toHaveTextContent('Rs. 50K')
    })

    it('lists each payment with its customer, project and status', async () => {
        signInAs('admin')
        storeCollections(twoPayments())

        renderDashboard()

        const row = await screen.findByRole('row', { name: /BBB222/ })
        expect(row).toHaveTextContent('Ruwan')
        expect(row).toHaveTextContent('Shop')
        expect(row).toHaveTextContent('In review')
        expect(row).toHaveTextContent('Rs. 20,000')
        expect(within(row).getByRole('link', { name: 'Open Shop' })).toHaveAttribute('href', '/admin/engagements/eng2')
    })

    // Asking for a refused collection rejects the whole load and blanks the page.
    it('never reads payments, engagements or customers for editors', async () => {
        signInAs('editor')
        storeCollections({ quotes: [buildQuote({ createdAt: today() })] }, { refused: ADMIN_ONLY })

        renderDashboard()

        expect(await metric('Quoted this month')).toHaveTextContent('Rs. 1K')
        expect(screen.queryByRole('heading', { name: 'Recent transactions' })).not.toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('narrows the payments to the search', async () => {
        signInAs('admin')
        storeCollections(twoPayments())
        const user = userEvent.setup()
        renderDashboard()
        const search = await screen.findByRole('searchbox', { name: 'Search transactions' })

        await user.type(search, 'ruwan')

        expect(screen.getByRole('row', { name: /BBB222/ })).toBeInTheDocument()
        expect(screen.queryByRole('row', { name: /AAA111/ })).not.toBeInTheDocument()
    })

    it('adds up the ticked payments', async () => {
        signInAs('admin')
        storeCollections(twoPayments())
        const user = userEvent.setup()
        renderDashboard()
        const selectAll = await screen.findByRole('checkbox', { name: 'Select all transactions' })

        await user.click(selectAll)

        expect(screen.getByText('2 selected, Rs. 70,000')).toBeInTheDocument()
    })

    it('points admins to a payment that needs checking', async () => {
        signInAs('admin')
        storeCollections(twoPayments())

        renderDashboard()

        expect(await screen.findByRole('link', { name: '1 payment is waiting for your review' })).toHaveAttribute(
            'href',
            '/admin/engagements',
        )
    })

    it('lets admins switch currency when both are in use', async () => {
        signInAs('admin')
        const store = twoPayments()
        store.invoices.push(buildInvoice({ id: 'ccc333', amount: 750, currency: 'USD', status: 'verified', verifiedAt: today() }))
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
        expect(screen.getByText('No messages yet.')).toBeInTheDocument()
        expect(screen.getByText('No pending testimonials.')).toBeInTheDocument()
    })

    it('reports a failed load instead of showing it as an empty business', async () => {
        signInAs('admin')
        storeCollections({}, { refused: ['quotes'] })

        renderDashboard()

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load dashboard data')
    })
})
