import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDoc, getDocs, updateDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { useAuth } from '../../admin/AuthContext'
import { AdminCustomers } from '../../admin/pages/Customers'
import { buildCustomer, buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'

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
}))

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

const storeCustomers = (customers = [buildCustomer()]) =>
    jest.mocked(getDocs).mockResolvedValue({
        docs: customers.map(({ id, ...data }) => ({ id, data: () => data })),
    } as never)

describe('AdminCustomers', () => {
    beforeEach(() => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin' }) })
        storeCustomers()
        jest.mocked(addDoc).mockResolvedValue(undefined as never)
        jest.mocked(updateDoc).mockResolvedValue(undefined)
    })

    it('adds a customer with only a name', async () => {
        const user = userEvent.setup()
        renderAtRoute(<AdminCustomers />, '/admin/customers')
        await user.click(await screen.findByRole('button', { name: 'New customer' }))
        await user.type(screen.getByLabelText('Name'), ' Ruwan ')

        await user.click(screen.getByRole('button', { name: 'Save customer' }))

        expect(jest.mocked(addDoc).mock.calls[0]).toEqual(['customers', {
            name: 'Ruwan',
            company: '',
            phone: '',
            email: '',
            address: '',
            createdAt: 'server-time',
        }])
    })

    it('changes a customer’s details', async () => {
        const user = userEvent.setup()
        renderAtRoute(<AdminCustomers />, '/admin/customers')
        await user.click(await screen.findByRole('button', { name: 'Edit Test Customer' }))
        await user.type(screen.getByLabelText('Phone'), '0770000000')

        await user.click(screen.getByRole('button', { name: 'Save customer' }))

        expect(jest.mocked(updateDoc).mock.calls[0]).toEqual([
            'customers/customer1',
            expect.objectContaining({ name: 'Test Customer', phone: '0770000000' }),
        ])
    })

    it('needs a name', async () => {
        const user = userEvent.setup()
        renderAtRoute(<AdminCustomers />, '/admin/customers')
        await user.click(await screen.findByRole('button', { name: 'New customer' }))

        await user.click(screen.getByRole('button', { name: 'Save customer' }))

        expect(screen.getByRole('alert')).toHaveTextContent('Enter the customer’s name.')
        expect(addDoc).not.toHaveBeenCalled()
    })

    it('shows the ceo the customers with nothing to add or edit', async () => {
        jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'ceo' }) })

        renderAtRoute(<AdminCustomers />, '/admin/customers')

        expect(await screen.findByRole('row', { name: /Test Customer/ })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /new customer|^edit/i })).not.toBeInTheDocument()
    })
})
