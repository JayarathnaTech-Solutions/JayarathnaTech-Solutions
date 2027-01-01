import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDoc, deleteDoc, getDocs, updateDoc } from 'firebase/firestore'
import { AdminAgreements } from '../../admin/pages/Agreements'
import { exportAgreementPdf } from '../../lib/agreementPdf'
import { toDay } from '../../lib/invoices'
import { buildAgreement } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('../../lib/agreementPdf', () => ({ exportAgreementPdf: jest.fn() }))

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

const storeAgreements = (agreements = [buildAgreement()]) =>
    jest.mocked(getDocs).mockResolvedValue({
        docs: agreements.map(({ id, ...data }) => ({ id, data: () => data })),
    } as never)

const renderAgreements = () => renderAtRoute(<AdminAgreements />, '/admin/agreements')

describe('AdminAgreements', () => {
    beforeEach(() => {
        storeAgreements()
        jest.mocked(addDoc).mockResolvedValue(undefined as never)
        jest.mocked(updateDoc).mockResolvedValue(undefined)
        jest.mocked(deleteDoc).mockResolvedValue(undefined)
    })

    it('saves a new agreement with the payment plan that was picked', async () => {
        const user = userEvent.setup()
        renderAgreements()
        await user.click(await screen.findByRole('button', { name: 'New agreement' }))
        await user.type(screen.getByLabelText('Client or company name'), ' Visa_Q ')
        await user.selectOptions(screen.getByLabelText('Payment Plan'), 'full')

        await user.click(screen.getByRole('button', { name: 'Save agreement' }))

        expect(jest.mocked(addDoc).mock.calls[0]).toEqual(['agreements', {
            clientName: 'Visa_Q',
            clientAddress: '',
            clientNic: '',
            effectiveDate: toDay(new Date()),
            paymentPlan: 'full',
            signedOn: toDay(new Date()),
            createdAt: 'server-time',
        }])
    })

    it('starts a new agreement with three payments, like a new quote', async () => {
        const user = userEvent.setup()
        renderAgreements()

        await user.click(await screen.findByRole('button', { name: 'New agreement' }))

        expect(screen.getByLabelText('Payment Plan')).toHaveValue('three')
    })

    it('keeps an agreement saved with the older split switch at 50/50', async () => {
        storeAgreements([{ ...buildAgreement({ paymentPlan: undefined }), splitPayment: true } as never])
        const user = userEvent.setup()
        renderAgreements()

        await user.click(await screen.findByRole('button', { name: 'Edit Test Client’s agreement' }))

        expect(screen.getByLabelText('Payment Plan')).toHaveValue('two')
    })

    it('changes a saved agreement', async () => {
        const user = userEvent.setup()
        renderAgreements()
        await user.click(await screen.findByRole('button', { name: 'Edit Test Client’s agreement' }))
        await user.type(screen.getByLabelText('Client NIC (individuals only)'), '200012345678')

        await user.click(screen.getByRole('button', { name: 'Save agreement' }))

        expect(jest.mocked(updateDoc).mock.calls[0]).toEqual([
            'agreements/agreement1',
            expect.objectContaining({ clientName: 'Test Client', clientNic: '200012345678', paymentPlan: 'two' }),
        ])
    })

    it('downloads the saved agreement', async () => {
        const user = userEvent.setup()
        renderAgreements()

        await user.click(await screen.findByRole('button', { name: 'Download Test Client’s agreement' }))

        expect(exportAgreementPdf).toHaveBeenCalledWith(buildAgreement())
    })

    it('deletes one only after asking', async () => {
        const user = userEvent.setup()
        renderAgreements()
        await user.click(await screen.findByRole('button', { name: 'Delete Test Client’s agreement' }))
        expect(deleteDoc).not.toHaveBeenCalled()

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

        expect(jest.mocked(deleteDoc).mock.calls).toEqual([['agreements/agreement1']])
    })

    it('says so when the agreements can’t be loaded, instead of looking empty', async () => {
        jest.mocked(getDocs).mockRejectedValue(new Error('permission-denied'))

        renderAgreements()

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load the agreements.')
        expect(screen.queryByText('No agreements yet.')).not.toBeInTheDocument()
    })

    it('keeps the form open when saving fails', async () => {
        jest.mocked(addDoc).mockRejectedValue(new Error('offline'))
        const user = userEvent.setup()
        renderAgreements()
        await user.click(await screen.findByRole('button', { name: 'New agreement' }))
        await user.type(screen.getByLabelText('Client or company name'), 'Visa_Q')

        await user.click(screen.getByRole('button', { name: 'Save agreement' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save.')
        expect(screen.getByLabelText('Client or company name')).toHaveValue('Visa_Q')
    })
})
