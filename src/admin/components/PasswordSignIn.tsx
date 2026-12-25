import { useState, type FormEvent } from 'react'
import { signInWithPassword } from '../../lib/staffSignIn'
import { adminFieldLabelClass, inputClass } from '../../lib/ui'

/** For staff without a Google account, such as the company's AI agents. */
export const PasswordSignIn = () => {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [signingIn, setSigningIn] = useState(false)
    const [problem, setProblem] = useState<string | null>(null)

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault()
        setSigningIn(true)
        setProblem(null)
        setProblem(await signInWithPassword(email, password))
        setSigningIn(false)
    }

    return (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 text-left">
            <div>
                <label htmlFor="sign-in-email" className={adminFieldLabelClass}>
                    Email
                </label>
                <input
                    id="sign-in-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={inputClass}
                />
            </div>
            <div>
                <label htmlFor="sign-in-password" className={adminFieldLabelClass}>
                    Password
                </label>
                <input
                    id="sign-in-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={inputClass}
                />
            </div>
            {problem && (
                <p role="alert" className="text-sm text-admin-danger">
                    {problem}
                </p>
            )}
            <button
                type="submit"
                disabled={signingIn}
                className="w-full rounded-lg bg-admin-accent-fill px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-admin-accent-fill-hover disabled:opacity-60"
            >
                {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
        </form>
    )
}
