import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Logo } from '../components/Logo'
import { signOutAccount } from '../lib/accounts'
import { adminSecondaryButtonClass } from '../lib/ui'
import { findNavItem, navItemsFor, roleLabels } from './adminNav'
import { useAuth } from './AuthContext'
import { AccountSwitcher } from './components/AccountSwitcher'
import { MobileNavDrawer, Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import type { StaffRole } from '../types'

// Interns only ever had the engagement pages, which are gone. They can still
// sign in, so tell them instead of showing a blank panel.
const NoPages = ({ staffRole }: { staffRole: StaffRole }) => (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-admin-bg p-6 text-center">
        <Logo variant="dark" />
        <h1 className="mt-4 text-xl font-semibold text-white">Nothing here for your role yet</h1>
        <p className="max-w-sm text-sm text-admin-body">
            You are signed in as {roleLabels[staffRole]}, which has no admin pages. Ask an admin to change your role if you need one.
        </p>
        <button type="button" onClick={() => void signOutAccount()} className={adminSecondaryButtonClass}>
            Sign out
        </button>
        <div className="w-full max-w-xs">
            <AccountSwitcher />
        </div>
    </main>
)

export function AdminLayout() {
    const { staff } = useAuth()
    const { pathname } = useLocation()
    const [mobileNavOpen, setMobileNavOpen] = useState(false)
    const [signOutOpen, setSignOutOpen] = useState(false)

    const askToSignOut = () => {
        setMobileNavOpen(false)
        setSignOutOpen(true)
    }

    const [firstPage] = navItemsFor(staff.role)
    if (!firstPage) return <NoPages staffRole={staff.role} />

    // Hiding a page from the sidebar doesn't stop someone opening its address.
    const currentPage = findNavItem(pathname)
    if (currentPage && !currentPage.visibleTo.includes(staff.role)) return <Navigate to={firstPage.to} replace />

    return (
        <div className="flex min-h-screen bg-admin-bg text-sm text-white">
            <Sidebar staff={staff} onSignOut={askToSignOut} />
            <MobileNavDrawer
                staff={staff}
                open={mobileNavOpen}
                onClose={() => setMobileNavOpen(false)}
                onSignOut={askToSignOut}
            />
            <div className="flex min-w-0 flex-1 flex-col">
                <Topbar staff={staff} mobileNavOpen={mobileNavOpen} onMenuClick={() => setMobileNavOpen((value) => !value)} />
                <main className="flex-1 p-4 sm:p-6">
                    <Outlet />
                </main>
            </div>
            {/* Not inside the sidebar: it is its own stacking layer, so the header and page would cover this. */}
            <ConfirmDialog
                open={signOutOpen}
                title="Sign out?"
                message="You'll need to sign in again to access the admin panel."
                confirmLabel="Sign Out"
                onConfirm={() => void signOutAccount()}
                onCancel={() => setSignOutOpen(false)}
            />
        </div>
    )
}
