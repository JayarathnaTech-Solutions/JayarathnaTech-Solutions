import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FirebaseError } from 'firebase/app'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { Login } from '../../admin/pages/Login'
import { useAuthStatus } from '../../admin/useAuthStatus'
import { signOutAccount } from '../../lib/accounts'
import { renderAtRoute } from '../support/render'

jest.mock('../../admin/useAuthStatus')
jest.mock('../../lib/accounts', () => ({ otherAccounts: jest.fn(() => []), switchAccount: jest.fn(), signOutAccount: jest.fn() }))

jest.mock('firebase/auth', () => ({
    ...jest.requireActual<typeof import('firebase/auth')>('firebase/auth'),
    signInWithEmailAndPassword: jest.fn(),
}))

const fillIn = async (user: ReturnType<typeof userEvent.setup>) => {
    renderAtRoute(<Login />, '/admin/login')
    await user.type(screen.getByLabelText('Email'), ' dilini@example.com ')
    await user.type(screen.getByLabelText('Password'), 'test-password')
}

const submit = () => screen.getByRole('button', { name: 'Sign in' })

describe('Login', () => {
    beforeEach(() => {
        jest.mocked(useAuthStatus).mockReturnValue({ status: 'signed-out' })
        jest.mocked(signInWithEmailAndPassword).mockResolvedValue({} as never)
    })

    it('still offers Google', () => {
        renderAtRoute(<Login />, '/admin/login')

        expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument()
    })

    it('signs in with an email and password', async () => {
        const user = userEvent.setup()
        await fillIn(user)

        await user.click(submit())

        expect(jest.mocked(signInWithEmailAndPassword).mock.calls.map(([, ...rest]) => rest)).toEqual([
            ['dilini@example.com', 'test-password'],
        ])
    })

    // One message for both, so it can't be used to find out who has a login.
    it.each(['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'])(
        'says the email or password is wrong for %s',
        async (code) => {
            const user = userEvent.setup()
            jest.mocked(signInWithEmailAndPassword).mockRejectedValue(new FirebaseError(code, code))
            await fillIn(user)

            await user.click(submit())

            expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
        },
    )

    it.each([
        ['auth/too-many-requests', 'Too many tries. Wait a few minutes and try again.'],
        ['auth/network-request-failed', 'Sign-in failed. Check your connection and try again.'],
    ])('explains %s', async (code, message) => {
        const user = userEvent.setup()
        jest.mocked(signInWithEmailAndPassword).mockRejectedValue(new FirebaseError(code, code))
        await fillIn(user)

        await user.click(submit())

        expect(await screen.findByRole('alert')).toHaveTextContent(message)
    })

    it('does not send twice while signing in', async () => {
        const user = userEvent.setup()
        jest.mocked(signInWithEmailAndPassword).mockReturnValue(new Promise(() => {}))
        await fillIn(user)

        await user.dblClick(submit())

        expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1)
    })

    it('signs out just this account to try another', async () => {
        const user = userEvent.setup()
        jest.mocked(useAuthStatus).mockReturnValue({ status: 'not-staff' })
        renderAtRoute(<Login />, '/admin/login')

        await user.click(screen.getByRole('button', { name: 'Try a different account' }))

        expect(signOutAccount).toHaveBeenCalledTimes(1)
    })

    it('says when the account is not on the staff list', () => {
        jest.mocked(useAuthStatus).mockReturnValue({ status: 'not-staff' })

        renderAtRoute(<Login />, '/admin/login')

        expect(screen.getByText('This account isn’t on the staff list.')).toBeInTheDocument()
    })
})
