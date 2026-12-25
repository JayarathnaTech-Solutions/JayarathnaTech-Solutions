import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getDocs } from 'firebase/firestore'
import { AdminStaff } from '../../admin/pages/Staff'
import { useAuth } from '../../admin/AuthContext'
import { useWork } from '../../lib/useWork'
import type { StaffRole } from '../../types'
import { buildStaffMember, buildWorkItem } from '../support/factories'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    getDocs: jest.fn(async () => ({ docs: [] })),
}))

jest.mock('../../lib/useWork', () => ({ useWork: jest.fn() }))

const storeStaffDocs = (...members: ReturnType<typeof buildStaffMember>[]) =>
    jest.mocked(getDocs).mockResolvedValueOnce({ docs: members.map(({ id, ...data }) => ({ id, data: () => data })) } as never)

const dev = buildStaffMember({ id: 'dev@example.com', email: 'dev@example.com', role: 'developer' })

const signInAs = (role: StaffRole) => mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

const mockedUseAuth = jest.mocked(useAuth)

describe('AdminStaff', () => {
    beforeEach(() => {
        jest.mocked(useWork).mockReturnValue({ items: [], error: false, reload: jest.fn(async () => undefined) })
    })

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

    it('shows the ceo the staff list with nothing to change', async () => {
        storeStaffDocs(dev)
        signInAs('ceo')

        render(<AdminStaff />)

        expect(await screen.findByText('dev@example.com')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /invite|edit|remove|personal info/i })).not.toBeInTheDocument()
    })

    it.each(['admin', 'hr', 'ceo'] as const)('shows %s how much open work each person has', async (role) => {
        storeStaffDocs(dev)
        jest.mocked(useWork).mockReturnValue({
            items: [
                buildWorkItem({ id: 'a', assignee: dev.email }),
                buildWorkItem({ id: 'b', assignee: dev.email, status: 'review' }),
                buildWorkItem({ id: 'c', assignee: dev.email, status: 'done' }),
            ],
            error: false,
            reload: jest.fn(async () => undefined),
        })
        signInAs(role)

        render(<AdminStaff />)

        const row = await screen.findByRole('row', { name: /dev@example.com/ })
        expect(within(row).getByRole('cell', { name: '2' })).toBeInTheDocument()
    })

    it('does not show a count when the work list fails to load', async () => {
        storeStaffDocs(dev)
        jest.mocked(useWork).mockReturnValue({ items: null, error: true, reload: jest.fn(async () => undefined) })
        signInAs('hr')

        render(<AdminStaff />)

        expect(await screen.findByRole('alert')).toHaveTextContent('open work')
    })

    it.each([
        ['admin', true],
        ['hr', false],
    ] as const)('for %s, offering the CEO role is %s', async (role, expected) => {
        const user = userEvent.setup()
        signInAs(role)
        render(<AdminStaff />)

        await user.click(screen.getByRole('button', { name: /invite staff/i }))

        const names = within(screen.getByLabelText('Role')).getAllByRole('option').map((option) => option.textContent)
        expect(names.includes('CEO')).toBe(expected)
    })

    it('does not let HR change the ceo', async () => {
        storeStaffDocs(buildStaffMember({ id: 'ceo@example.com', email: 'ceo@example.com', role: 'ceo' }))
        signInAs('hr')

        render(<AdminStaff />)

        expect(await screen.findByRole('button', { name: 'Edit ceo@example.com' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Remove ceo@example.com' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Personal info for ceo@example.com' })).toBeDisabled()
        expect(screen.getByText('CEO')).toBeInTheDocument()
    })

    it.each([
        ['hr', 'HR'],
        ['qa', 'QA'],
        ['uiux', 'UI/UX'],
    ] as const)('writes the %s role as %s', async (role, label) => {
        const { id, ...member } = buildStaffMember({ id: 'someone@example.com', role })
        jest.mocked(getDocs).mockResolvedValueOnce({ docs: [{ id, data: () => member }] } as never)
        signInAs('admin')

        render(<AdminStaff />)

        expect(await screen.findByText(label)).toBeInTheDocument()
    })
})
