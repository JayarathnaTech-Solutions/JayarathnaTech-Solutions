import { describe, expect, it, jest } from '@jest/globals'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getDocs } from 'firebase/firestore'
import { AdminStaff } from '../../admin/pages/Staff'
import { useAuth } from '../../admin/AuthContext'
import { buildStaffMember } from '../support/factories'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    getDocs: jest.fn(async () => ({ docs: [] })),
}))

const mockedUseAuth = jest.mocked(useAuth)

describe('AdminStaff', () => {
    it('restricts the staff management screen to Admins and HR', () => {
        mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'editor' }) })

        render(<AdminStaff />)

        expect(screen.getByRole('heading', { name: /restricted/i })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /invite staff/i })).not.toBeInTheDocument()
    })

    it('shows the staff management UI for Admins', () => {
        mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'admin' }) })

        render(<AdminStaff />)

        expect(screen.getByRole('button', { name: /invite staff/i })).toBeInTheDocument()
    })

    it('shows the staff management UI for HR', () => {
        mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'hr' }) })

        render(<AdminStaff />)

        expect(screen.getByRole('button', { name: /invite staff/i })).toBeInTheDocument()
    })

    it.each([
        ['admin', true],
        ['hr', false],
    ] as const)('for %s, offering the finance role is %s', async (role, expected) => {
        const user = userEvent.setup()
        mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })
        render(<AdminStaff />)

        await user.click(screen.getByRole('button', { name: /invite staff/i }))

        const names = within(screen.getByLabelText('Role')).getAllByRole('option').map((option) => option.textContent)
        expect(names.includes('Finance')).toBe(expected)
    })

    it('does not let HR change someone in finance', async () => {
        const { id, ...member } = buildStaffMember({ id: 'dilini@example.com', email: 'dilini@example.com', role: 'finance' })
        jest.mocked(getDocs).mockResolvedValueOnce({ docs: [{ id, data: () => member }] } as never)
        mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role: 'hr' }) })

        render(<AdminStaff />)

        expect(await screen.findByRole('button', { name: 'Edit dilini@example.com' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Remove dilini@example.com' })).toBeDisabled()
    })
})
