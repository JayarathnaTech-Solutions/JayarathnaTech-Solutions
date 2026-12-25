import { useEffect, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { rememberAccount, signOutAccount } from '../lib/accounts'
import { useAuthStatus } from './useAuthStatus'
import { AuthContext } from './AuthContext'

function CheckingScreen() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
            <div
                role="status"
                aria-label="Loading"
                className="h-10 w-10 animate-spin rounded-full border-2 border-slate-300 border-t-blue-400"
            />
        </div>
    )
}

function NotStaff() {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-slate-50 px-6 text-center text-slate-900">
            <h1 className="text-2xl font-bold">Access restricted</h1>
            <p className="max-w-sm text-sm text-slate-500">
                Your account isn&rsquo;t on the staff list. Admin access is invite-only — contact an
                administrator if you believe this is a mistake.
            </p>
            <button
                type="button"
                onClick={() => void signOutAccount()}
                className="mt-4 text-sm font-medium text-blue-600 hover:text-blue-500"
            >
                Sign in with a different account
            </button>
        </div>
    )
}

export function RequireAuth({ children }: { children: ReactNode }) {
    const authStatus = useAuthStatus()

    useEffect(() => {
        // Only the account switcher depends on this, so a failure must not block the panel.
        if (authStatus.status === 'authorized') void rememberAccount(authStatus.staff).catch(() => {})
    }, [authStatus])

    if (authStatus.status === 'checking') return <CheckingScreen />
    if (authStatus.status === 'signed-out') return <Navigate to="/admin/login" replace />
    if (authStatus.status === 'not-staff') return <NotStaff />

    return (
        <AuthContext.Provider value={{ user: authStatus.user, staff: authStatus.staff }}>
            {children}
        </AuthContext.Provider>
    )
}
