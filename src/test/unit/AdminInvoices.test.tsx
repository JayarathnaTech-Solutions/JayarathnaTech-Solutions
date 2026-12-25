import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { useAuth } from '../../admin/AuthContext'
import { AdminInvoices } from '../../admin/pages/Invoices'
import { BillingError, issueInvoice, loadBilling, recordPayment, voidInvoice } from '../../lib/billing'
import { addDays, toDay } from '../../lib/invoices'
import { useInvoiceSources } from '../../lib/useInvoiceSources'
import { buildBillingContact, buildCustomer, buildInvoice, buildQuote, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/billing', () => ({
    ...jest.requireActual<typeof import('../../lib/billing')>('../../lib/billing'),
    loadBilling: jest.fn(),
    issueInvoice: jest.fn(),
    recordPayment: jest.fn(),
    voidInvoice: jest.fn(),
}))

jest.mock('../../lib/useInvoiceSources', () => ({ useInvoiceSources: jest.fn() }))

const TODAY = toDay(new Date())
const STAFF_EMAIL = 'admin@example.com'

const due = buildInvoice({ billTo: buildBillingContact({ name: 'Amaya' }), dueDate: addDays(TODAY, 5) })
const overdue = buildInvoice({ id: 'INV-000002', number: 'INV-000002', dueDate: addDays(TODAY, -1), total: 500 })
const paid = buildInvoice({ id: 'INV-000003', number: 'INV-000003', amountPaid: 1000 })
const voided = buildInvoice({ id: 'INV-000004', number: 'INV-000004', voidedAt: '2026-12-01T00:00:00.000Z' })

const renderInvoices = (route = '/admin/invoices?status=all') => renderAtRoute(<AdminInvoices />, route)

const shownNumbers = async () => {
    const table = await screen.findByRole('table', { name: 'Invoices' })
    return within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent?.slice(0, 10))
}

describe('AdminInvoices', () => {
    beforeEach(() => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin', email: STAFF_EMAIL }) })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [due, overdue, paid, voided], receipts: [] })
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [], isLoading: false })
    })

    it('adds up what is still owed, without paid and void invoices', async () => {
        renderInvoices()

        expect(await screen.findByText('Rs. 1,500 still owed to you')).toBeInTheDocument()
    })

    it.each([
        ['due', ['INV-000001', 'INV-000002']],
        ['overdue', ['INV-000002']],
        ['paid', ['INV-000003']],
        ['void', ['INV-000004']],
    ])('shows only %s invoices from a link', async (status, expected) => {
        renderInvoices(`/admin/invoices?status=${status}`)

        expect(await shownNumbers()).toEqual(expected)
    })

    it('opens on what is still owed, because paid invoices are under Receipts', async () => {
        renderInvoices('/admin/invoices')

        expect(await shownNumbers()).toEqual(['INV-000001', 'INV-000002'])
    })

    it('finds a paid invoice from a link to its number', async () => {
        renderInvoices('/admin/invoices?search=INV-000003')

        expect(await shownNumbers()).toEqual(['INV-000003'])
    })

    it('finds an invoice by customer', async () => {
        const user = userEvent.setup()
        renderInvoices()
        await screen.findByRole('table', { name: 'Invoices' })

        await user.type(screen.getByRole('searchbox', { name: 'Search invoices' }), 'amaya')

        expect(await shownNumbers()).toEqual(['INV-000001'])
    })

    it('issues an invoice filled in from a quote', async () => {
        const user = userEvent.setup()
        jest.mocked(issueInvoice).mockResolvedValue('INV-000005')
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [buildQuote({ profitPercent: 10 })], isLoading: false })
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'New invoice' }))
        await user.selectOptions(screen.getByLabelText('Fill in from a quote'), 'quote1')

        await user.click(screen.getByRole('button', { name: 'Issue invoice' }))

        expect(await screen.findByText('INV-000005 is issued.')).toBeInTheDocument()
        expect(issueInvoice).toHaveBeenCalledWith(
            expect.objectContaining({
                billTo: buildBillingContact({ name: 'Test Client', email: 'client@example.com' }),
                items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1100 }],
                issueDate: TODAY,
                dueDate: addDays(TODAY, 14),
            }),
            STAFF_EMAIL,
            'quote1',
        )
    })

    it('starts from the quote it was opened for', () => {
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [buildQuote()], isLoading: false })

        renderInvoices('/admin/invoices?quote=quote1')

        expect(screen.getByLabelText('Name')).toHaveValue('Test Client')
        expect(screen.getByLabelText('Unit price')).toHaveValue(1000)
    })

    it('warns when the quote looks invoiced already', async () => {
        const invoiced = buildInvoice({ billTo: buildBillingContact({ name: 'Test Client' }), issueDate: '2026-12-10' })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [invoiced], receipts: [] })
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [buildQuote()], isLoading: false })

        renderInvoices('/admin/invoices?quote=quote1')

        expect(await screen.findByRole('note')).toHaveTextContent(
            'Test Client already has INV-000001 for Rs. 1,000, dated 10 Dec 2026.',
        )
    })

    it('waits for the quote before showing the form', () => {
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [], isLoading: true })

        renderInvoices('/admin/invoices?quote=quote1')

        expect(screen.queryByRole('button', { name: 'Issue invoice' })).not.toBeInTheDocument()
    })

    it('fills in the customer’s details', async () => {
        const user = userEvent.setup()
        jest.mocked(useInvoiceSources).mockReturnValue({
            customers: [buildCustomer({ name: 'Ruwan', phone: '0770000000' })],
            quotes: [],
            isLoading: false,
        })
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'New invoice' }))

        await user.selectOptions(screen.getByLabelText('Fill in from a customer'), 'customer1')

        expect(screen.getByLabelText('Name')).toHaveValue('Ruwan')
        expect(screen.getByLabelText('Phone')).toHaveValue('0770000000')
    })

    it('opens the form straight from the dashboard’s button', () => {
        renderInvoices('/admin/invoices?new=1')

        expect(screen.getByRole('dialog', { name: 'New invoice' })).toBeInTheDocument()
    })

    it('does not issue an incomplete invoice', async () => {
        const user = userEvent.setup()
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'New invoice' }))

        await user.click(screen.getByRole('button', { name: 'Issue invoice' }))

        expect(screen.getByRole('alert')).toHaveTextContent('Enter who the invoice is for.')
        expect(issueInvoice).not.toHaveBeenCalled()
    })

    it('records a part payment', async () => {
        const user = userEvent.setup()
        jest.mocked(recordPayment).mockResolvedValue('RCT-000001')
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'Record payment for INV-000001' }))
        const amount = screen.getByLabelText('Amount received (LKR)')
        await user.clear(amount)
        await user.type(amount, '400')

        await user.click(screen.getByRole('button', { name: 'Save payment' }))

        expect(await screen.findByText('Payment saved. The receipt is RCT-000001, under Receipts.')).toBeInTheDocument()
        expect(recordPayment).toHaveBeenCalledWith(
            due,
            { amount: 400, paymentDate: TODAY, method: 'bank_transfer' },
            STAFF_EMAIL,
        )
    })

    it('needs a reason to void an invoice', async () => {
        const user = userEvent.setup()
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'Void INV-000001' }))

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Void INV-000001' }))

        expect(screen.getByRole('alert')).toHaveTextContent('Enter a reason.')
        expect(voidInvoice).not.toHaveBeenCalled()
    })

    it('says why an invoice can’t be voided', async () => {
        const user = userEvent.setup()
        jest.mocked(voidInvoice).mockRejectedValue(new BillingError('Void this invoice’s receipts first.'))
        renderInvoices()
        await user.click(await screen.findByRole('button', { name: 'Void INV-000003' }))
        await user.type(screen.getByLabelText('Reason'), 'Wrong amount')

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Void INV-000003' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Void this invoice’s receipts first.')
    })

    it('does not offer payment or voiding for a void invoice', async () => {
        renderInvoices()

        expect(await screen.findByRole('button', { name: 'Record payment for INV-000004' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Void INV-000004' })).toBeDisabled()
    })

    it('reports a failed load instead of an empty list', async () => {
        jest.mocked(loadBilling).mockRejectedValue(new Error('permission-denied'))

        renderInvoices()

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load your accounts.')
        expect(screen.queryByText('No invoices yet.')).not.toBeInTheDocument()
    })
})

describe('AdminInvoices for the CEO', () => {
    beforeEach(() => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'ceo' }) })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [due], receipts: [] })
        jest.mocked(useInvoiceSources).mockReturnValue({ customers: [], quotes: [], isLoading: false })
    })

    it('offers only the PDF', async () => {
        renderInvoices()

        expect(await screen.findByRole('button', { name: 'Download INV-000001' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /record payment|^copy|^void INV|new invoice/i })).not.toBeInTheDocument()
    })

    it.each(['/admin/invoices?new=1', '/admin/invoices?quote=quote1'])('opens no new invoice from %s', async (route) => {
        renderInvoices(route)

        expect(await screen.findByRole('table', { name: 'Invoices' })).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})
