import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Route, Routes } from 'react-router'
import { AdminLayout } from '../../admin/AdminLayout'
import { useAuth } from '../../admin/AuthContext'
import { Login } from '../../admin/pages/Login'
import { RequireAuth } from '../../admin/RequireAuth'
import { useAuthStatus } from '../../admin/useAuthStatus'
import { addAccount, otherAccounts, rememberAccount, signOutAccount, switchAccount } from '../../lib/accounts'
import { buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))
jest.mock('../../admin/useAuthStatus')
jest.mock('../../lib/accounts', () => ({
    otherAccounts: jest.fn(),
    rememberAccount: jest.fn(),
    switchAccount: jest.fn(),
    addAccount: jest.fn(),
    signOutAccount: jest.fn(),
}))

const saved = { slot: 'account-2', email: 'dev@example.com', name: 'Dev Person' }
const staff = buildStaffMember({ role: 'admin', name: 'Amaya' })

const renderLayout = () =>
    renderAtRoute(
        <Routes>
            <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<p>Dashboard page</p>} />
            </Route>
        </Routes>,
        '/admin',
    )

const openSwitcher = async (user: ReturnType<typeof userEvent.setup>) => {
    renderLayout()
    await user.click(screen.getByRole('button', { name: 'Switch account' }))
}

beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff })
    jest.mocked(useAuthStatus).mockReturnValue({ status: 'signed-out' })
    jest.mocked(otherAccounts).mockReturnValue([saved])
    jest.mocked(rememberAccount).mockResolvedValue(undefined)
    jest.mocked(signOutAccount).mockResolvedValue(undefined)
})

describe('switching accounts', () => {
    it('switches to someone already signed in', async () => {
        const user = userEvent.setup()
        await openSwitcher(user)

        await user.click(screen.getByRole('button', { name: /Dev Person.*dev@example.com/ }))

        expect(switchAccount).toHaveBeenCalledWith('account-2')
    })

    it('adds another account', async () => {
        const user = userEvent.setup()
        await openSwitcher(user)

        await user.click(screen.getByRole('button', { name: 'Add another account' }))

        expect(addAccount).toHaveBeenCalledTimes(1)
    })

    it('signs out only the current person', async () => {
        const user = userEvent.setup()
        renderLayout()
        await user.click(screen.getByRole('button', { name: 'Sign out' }))

        await user.click(screen.getByRole('button', { name: 'Sign Out' }))

        expect(signOutAccount).toHaveBeenCalledTimes(1)
    })

    it('offers each signed-in person on the sign-in page', async () => {
        const user = userEvent.setup()
        renderAtRoute(<Login />, '/admin/login')

        await user.click(screen.getByRole('button', { name: /Dev Person.*dev@example.com/ }))

        expect(switchAccount).toHaveBeenCalledWith('account-2')
    })

    it('shows no list on the sign-in page when nobody is signed in', () => {
        jest.mocked(otherAccounts).mockReturnValue([])

        renderAtRoute(<Login />, '/admin/login')

        expect(screen.queryByText('Signed in on this browser')).not.toBeInTheDocument()
    })

    it('remembers the person once they are authorized', () => {
        jest.mocked(useAuthStatus).mockReturnValue({ status: 'authorized', user: {} as User, staff })

        renderAtRoute(<RequireAuth><p>Inside</p></RequireAuth>, '/admin')

        expect(rememberAccount).toHaveBeenCalledTimes(1)
        expect(rememberAccount).toHaveBeenCalledWith(staff)
    })

    it('does not remember someone who is not staff', () => {
        jest.mocked(useAuthStatus).mockReturnValue({ status: 'not-staff' })

        renderAtRoute(<RequireAuth><p>Inside</p></RequireAuth>, '/admin')

        expect(rememberAccount).not.toHaveBeenCalled()
    })
})
