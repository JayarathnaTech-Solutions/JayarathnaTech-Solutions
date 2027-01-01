import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDoc, getDoc, getDocs, updateDoc, type DocumentData, type QuerySnapshot } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { useAuth } from '../../admin/AuthContext'
import { AdminQuotes } from '../../admin/pages/Quotes'
import { exportQuotePdf } from '../../lib/quotePdf'
import { buildBankDetails, buildStaffMember } from '../support/factories'
import { bankDetailsSnapshot } from '../support/firestoreFakes'
import { renderAtRoute } from '../support/render'
import type { StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    getDoc: jest.fn(),
    getDocs: jest.fn(async () => ({ docs: [] })),
    addDoc: jest.fn(async () => ({ id: 'new-quote' })),
    updateDoc: jest.fn(async () => undefined),
}))

// The PDF builder is the boundary: react-pdf can't render in jsdom, and what
// matters here is which quote the form hands it.
jest.mock('../../lib/quotePdf', () => ({
    exportQuotePdf: jest.fn(async () => undefined),
}))

const mockedGetDoc = jest.mocked(getDoc)
const mockedGetDocs = jest.mocked(getDocs)
const mockedAddDoc = jest.mocked(addDoc)
const mockedUpdateDoc = jest.mocked(updateDoc)
const mockedExportQuotePdf = jest.mocked(exportQuotePdf)

// The quotes list is one getDocs call; each entry is the raw Firestore data
// for one quote, so a test can omit a field the way an older document would.
const listQuotes = (...quotes: DocumentData[]) => {
    const docs = quotes.map((data, index) => ({ id: `quote-${index}`, data: () => data }))
    mockedGetDocs.mockResolvedValue({ docs } as unknown as QuerySnapshot<DocumentData>)
}

const storedQuote = (overrides: DocumentData = {}): DocumentData => ({
    clientName: 'FinCorp',
    clientEmail: 'finance@fincorp.com',
    lineItems: [{ description: 'Web App', quantity: 1, unitPrice: 1000 }],
    status: 'draft',
    currency: 'USD',
    createdAt: '2026-01-15T00:00:00.000Z',
    ...overrides,
})

const openStoredQuote = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByText('FinCorp'))
}

// The bank account set up in Settings (settings/bankDetails, read with getDoc).
const companyBankAccount = buildBankDetails({ bankName: 'Sampath Bank', accountNumber: '0011223344' })
const setUpBankAccount = (bankDetails = companyBankAccount) => mockedGetDoc.mockResolvedValue(bankDetailsSnapshot(bankDetails))

const bankDetailsTick = () => screen.getByRole('checkbox', { name: /include bank transfer details in pdf/i })

const paymentPlan = () => screen.getByRole('combobox', { name: 'Payment Plan' })

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

const renderQuotes = () => renderAtRoute(<AdminQuotes />, '/admin/quotes')

describe('AdminQuotes', () => {
    beforeEach(() => {
        signInAs('admin')
        mockedGetDoc.mockResolvedValue(bankDetailsSnapshot(null))
    })

    it('does not offer AI BRD & SRS generation on an accepted quote', async () => {
        listQuotes(storedQuote({ status: 'accepted', customerRequirements: 'A booking app' }))
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(screen.queryByRole('button', { name: /generate brd/i })).not.toBeInTheDocument()
        expect(screen.queryByText(/project documents/i)).not.toBeInTheDocument()
    })

    it('splits the payment into three parts by default on a new quote', async () => {
        const user = userEvent.setup()
        renderQuotes()

        await user.click(screen.getByRole('button', { name: /new quote/i }))

        expect(paymentPlan()).toHaveValue('three')
        expect(screen.getByText(/deposit \(30%\)/i)).toBeInTheDocument()
        expect(screen.getByText(/second payment \(30%\)/i)).toBeInTheDocument()
        expect(screen.getByText(/balance \(40%\)/i)).toBeInTheDocument()
    })

    it('shows a deposit and a balance once two payments are picked', async () => {
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))

        await user.selectOptions(paymentPlan(), 'two')

        expect(screen.getByText(/deposit \(50%\)/i)).toBeInTheDocument()
        expect(screen.getByText(/balance \(50%\)/i)).toBeInTheDocument()
        expect(screen.queryByText(/second payment/i)).not.toBeInTheDocument()
    })

    it('shows only the grand total once full payment is picked', async () => {
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))

        await user.selectOptions(paymentPlan(), 'full')

        expect(screen.queryByText(/deposit \(/i)).not.toBeInTheDocument()
        expect(screen.queryByText(/balance \(/i)).not.toBeInTheDocument()
        expect(screen.getByText('Grand Total')).toBeInTheDocument()
        expect(screen.getByText(/single payment/i)).toBeInTheDocument()
    })

    it('starts a new quote in rupees', async () => {
        const user = userEvent.setup()
        renderQuotes()

        await user.click(screen.getByRole('button', { name: /new quote/i }))

        expect(screen.getByLabelText(/currency/i)).toHaveValue('LKR')
    })

    it('keeps the currency a quote was saved in', async () => {
        listQuotes(storedQuote({ currency: 'USD' }))
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(screen.getByLabelText(/currency/i)).toHaveValue('USD')
    })

    it('saves a new quote with the payment plan that was picked', async () => {
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))
        await user.type(screen.getByLabelText(/client name/i), 'FinCorp')
        await user.selectOptions(paymentPlan(), 'full')

        await user.click(screen.getByRole('button', { name: /save quote/i }))

        expect(mockedAddDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ paymentPlan: 'full' }))
    })

    it('reopens a quote with the payment plan it was saved with', async () => {
        listQuotes(storedQuote({ paymentPlan: 'three' }))
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(paymentPlan()).toHaveValue('three')
    })

    it('keeps an older full-payment quote as a full payment', async () => {
        listQuotes(storedQuote({ splitPayment: false }))
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(paymentPlan()).toHaveValue('full')
    })

    it('keeps a quote saved before the payment options existed at 50/50', async () => {
        listQuotes(storedQuote())
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(paymentPlan()).toHaveValue('two')
    })

    it('saves the payment plan when editing an existing quote', async () => {
        listQuotes(storedQuote())
        const user = userEvent.setup()
        renderQuotes()
        await openStoredQuote(user)
        await user.selectOptions(paymentPlan(), 'three')

        await user.click(screen.getByRole('button', { name: /save quote/i }))

        expect(mockedUpdateDoc).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ paymentPlan: 'three' }))
    })

    it('exports the PDF with the payment plan that was picked', async () => {
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))
        await user.selectOptions(paymentPlan(), 'full')

        await user.click(screen.getByRole('button', { name: /export pdf/i }))

        await waitFor(() => expect(mockedExportQuotePdf).toHaveBeenCalledWith(expect.objectContaining({ paymentPlan: 'full' }), null))
    })

    it('ticks bank details by default and previews the account that will print', async () => {
        setUpBankAccount()
        const user = userEvent.setup()
        renderQuotes()

        await user.click(screen.getByRole('button', { name: /new quote/i }))

        expect(await screen.findByText(/sampath bank/i)).toBeInTheDocument()
        expect(screen.getByText(/0011223344/)).toBeInTheDocument()
        expect(bankDetailsTick()).toBeChecked()
    })

    it('disables the bank details tick until a bank account is set up in Settings', async () => {
        const user = userEvent.setup()
        renderQuotes()

        await user.click(screen.getByRole('button', { name: /new quote/i }))

        expect(await screen.findByText(/no bank account set up yet/i)).toBeInTheDocument()
        expect(bankDetailsTick()).toBeDisabled()
        expect(bankDetailsTick()).not.toBeChecked()
    })

    it('holds the bank details tick while the bank account is loading', async () => {
        mockedGetDoc.mockReturnValue(new Promise(() => {}))
        const user = userEvent.setup()
        renderQuotes()

        await user.click(screen.getByRole('button', { name: /new quote/i }))

        expect(screen.getByText(/loading the bank account/i)).toBeInTheDocument()
        expect(bankDetailsTick()).toBeDisabled()
    })

    it('exports the PDF with the bank account currently saved in Settings', async () => {
        listQuotes(storedQuote())
        setUpBankAccount(buildBankDetails({ bankName: 'Hatton National Bank', accountNumber: '5566778899' }))
        const user = userEvent.setup()
        renderQuotes()
        await openStoredQuote(user)
        await screen.findByText(/hatton national bank/i)

        await user.click(screen.getByRole('button', { name: /export pdf/i }))

        await waitFor(() =>
            expect(mockedExportQuotePdf).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({ bankName: 'Hatton National Bank', accountNumber: '5566778899' }),
            ),
        )
    })

    it('leaves the bank account off the PDF when the tick is cleared', async () => {
        setUpBankAccount()
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))
        await screen.findByText(/sampath bank/i)
        await user.click(bankDetailsTick())

        await user.click(screen.getByRole('button', { name: /export pdf/i }))

        await waitFor(() => expect(mockedExportQuotePdf).toHaveBeenCalledWith(expect.anything(), null))
    })

    it('saves the bank details choice without copying the bank account onto the quote', async () => {
        setUpBankAccount()
        const user = userEvent.setup()
        renderQuotes()
        await user.click(screen.getByRole('button', { name: /new quote/i }))
        await screen.findByText(/sampath bank/i)
        await user.type(screen.getByLabelText(/client name/i), 'FinCorp')
        await user.click(bankDetailsTick())

        await user.click(screen.getByRole('button', { name: /save quote/i }))

        const savedQuote = mockedAddDoc.mock.calls[0][1]
        expect(savedQuote).toEqual(expect.objectContaining({ includeBankDetails: false }))
        expect(savedQuote).not.toHaveProperty('accountNumber')
        expect(savedQuote).not.toHaveProperty('bankDetails')
    })

    it('reopens a quote with the bank details tick cleared when it was saved that way', async () => {
        listQuotes(storedQuote({ includeBankDetails: false }))
        setUpBankAccount()
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        await waitFor(() => expect(bankDetailsTick()).toBeEnabled())
        expect(bankDetailsTick()).not.toBeChecked()
        expect(screen.queryByText(/0011223344/)).not.toBeInTheDocument()
    })

    it('ticks bank details on a quote saved before the option existed', async () => {
        listQuotes(storedQuote())
        setUpBankAccount()
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        await waitFor(() => expect(bankDetailsTick()).toBeChecked())
    })

    it('offers to turn a quote into an invoice', async () => {
        listQuotes(storedQuote())

        renderQuotes()

        expect(await screen.findByRole('link', { name: 'Convert FinCorp’s quote to an invoice' })).toHaveAttribute(
            'href',
            '/admin/invoices?quote=quote-0',
        )
    })

    it('offers it to finance too', async () => {
        signInAs('finance')
        listQuotes(storedQuote({ status: 'accepted' }))

        renderQuotes()

        expect(await screen.findByRole('link', { name: /convert/i })).toBeInTheDocument()
    })

    it('links to the invoice once there is one', async () => {
        listQuotes(storedQuote({ status: 'accepted', invoiceNumber: 'INV-000007' }))

        renderQuotes()

        expect(await screen.findByRole('link', { name: 'Open INV-000007' })).toHaveAttribute(
            'href',
            '/admin/invoices?search=INV-000007',
        )
    })

    it.each([
        ['a rejected quote', 'admin', 'rejected'],
        ['an editor, who can’t open invoices', 'editor', 'accepted'],
    ] as const)('does not offer it for %s', async (_case, role, status) => {
        signInAs(role)
        listQuotes(storedQuote({ status }))

        renderQuotes()

        await screen.findByText('FinCorp')
        expect(screen.queryByRole('link', { name: /convert/i })).not.toBeInTheDocument()
    })
})

describe('AdminQuotes for the CEO', () => {
    beforeEach(() => {
        signInAs('ceo')
        mockedGetDoc.mockResolvedValue(bankDetailsSnapshot(null))
    })

    it('offers no new quote and no conversion', async () => {
        listQuotes(storedQuote())

        renderQuotes()

        expect(await screen.findByText('FinCorp')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'New Quote' })).not.toBeInTheDocument()
        expect(screen.queryByRole('link', { name: /convert/i })).not.toBeInTheDocument()
    })

    it('still links to the invoice of a converted quote', async () => {
        listQuotes(storedQuote({ invoiceNumber: 'INV-000009' }))

        renderQuotes()

        expect(await screen.findByRole('link', { name: 'Open INV-000009' })).toBeInTheDocument()
    })

    it('opens a quote to read, with only the PDF to take', async () => {
        listQuotes(storedQuote({ customerRequirements: 'A booking app' }))
        const user = userEvent.setup()
        renderQuotes()

        await openStoredQuote(user)

        expect(screen.getByLabelText('Client Name')).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Export PDF' })).toBeEnabled()
        expect(screen.queryByRole('button', { name: /save|beautify|line item/i })).not.toBeInTheDocument()
    })
})
