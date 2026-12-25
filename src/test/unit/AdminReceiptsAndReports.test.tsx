import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { useAuth } from '../../admin/AuthContext'
import { AdminReceipts } from '../../admin/pages/Receipts'
import { AdminReports } from '../../admin/pages/Reports'
import { loadBilling, voidReceipt } from '../../lib/billing'
import { buildInvoice, buildReceipt, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/billing', () => ({
    ...jest.requireActual<typeof import('../../lib/billing')>('../../lib/billing'),
    loadBilling: jest.fn(),
    voidReceipt: jest.fn(),
}))

const STAFF_EMAIL = 'admin@example.com'

beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin', email: STAFF_EMAIL }) })
})

describe('AdminReceipts', () => {
    it('lists each receipt with its invoice, method and amount', async () => {
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [buildReceipt()] })

        renderAtRoute(<AdminReceipts />, '/admin/receipts')

        const row = await screen.findByRole('row', { name: /RCT-000001/ })
        expect(row).toHaveTextContent('INV-000001')
        expect(row).toHaveTextContent('Bank transfer')
        expect(row).toHaveTextContent('Rs. 1,000')
    })

    it('lists an old payment that never had a receipt, without offering to void it', async () => {
        jest.mocked(loadBilling).mockResolvedValue({
            invoices: [],
            receipts: [buildReceipt({ number: 'RCT-SIWKRV', hasDocument: false })],
        })

        renderAtRoute(<AdminReceipts />, '/admin/receipts')

        expect(await screen.findByRole('button', { name: 'Void RCT-SIWKRV' })).toBeDisabled()
    })

    it('voids a receipt with a reason', async () => {
        const user = userEvent.setup()
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [buildReceipt()] })
        jest.mocked(voidReceipt).mockResolvedValue(undefined)
        renderAtRoute(<AdminReceipts />, '/admin/receipts')
        await user.click(await screen.findByRole('button', { name: 'Void RCT-000001' }))
        await user.type(screen.getByLabelText('Reason'), 'Cheque bounced')

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Void RCT-000001' }))

        expect(voidReceipt).toHaveBeenCalledWith('RCT-000001', 'Cheque bounced', STAFF_EMAIL)
    })
})

describe('AdminReports', () => {
    const chooseDates = async (from: string, to: string) => {
        renderAtRoute(<AdminReports />, '/admin/reports')
        fireEvent.change(await screen.findByLabelText('From'), { target: { value: from } })
        fireEvent.change(screen.getByLabelText('To'), { target: { value: to } })
    }

    it('totals the sales inside the chosen dates', async () => {
        jest.mocked(loadBilling).mockResolvedValue({
            invoices: [buildInvoice({ issueDate: '2026-12-07' }), buildInvoice({ id: 'later', issueDate: '2026-12-08' })],
            receipts: [],
        })

        await chooseDates('2026-12-07', '2026-12-07')

        expect(await screen.findByRole('row', { name: /^Total for Website/ })).toHaveTextContent('LKR1,000.00')
    })

    it('offers no PDF when nothing was sold', async () => {
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [] })

        await chooseDates('2026-12-07', '2026-12-07')

        expect(await screen.findByText('No sales in this period.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Download PDF' })).toBeDisabled()
    })
})

describe('AdminReceipts for the CEO', () => {
    it('offers only the PDF', async () => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'ceo' }) })
        jest.mocked(loadBilling).mockResolvedValue({ invoices: [], receipts: [buildReceipt()] })

        renderAtRoute(<AdminReceipts />, '/admin/receipts')

        expect(await screen.findByRole('button', { name: 'Download RCT-000001' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Void RCT-000001' })).not.toBeInTheDocument()
    })
})
