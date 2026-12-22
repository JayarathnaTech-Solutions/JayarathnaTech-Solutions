import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase/config'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useAuth } from './AuthContext'
import { MobileNavDrawer, Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import type { StaffRole } from '../types'

export function AdminLayout() {
    const { staff } = useAuth()
    const { pathname } = useLocation()
    const [mobileNavOpen, setMobileNavOpen] = useState(false)
    const [signOutOpen, setSignOutOpen] = useState(false)

    const askToSignOut = () => {
        setMobileNavOpen(false)
        setSignOutOpen(true)
    }

    // Developer/QA/Intern only have Engagements in the nav — bounce them out
    // of any other admin route (e.g. the `/admin` dashboard index) instead
    // of rendering a page they otherwise can't get to via the sidebar.
    const engagementOnlyRoles: StaffRole[] = ['developer', 'qa', 'intern', 'uiux']
    if (engagementOnlyRoles.includes(staff.role) && !pathname.startsWith('/admin/engagements')) {
        return <Navigate to="/admin/engagements" replace />
    }

    // HR is scoped to staff management only — nav hiding alone wouldn't stop
    // a direct URL hit to e.g. /admin/settings, so enforce it here too.
    if (staff.role === 'hr' && !pathname.startsWith('/admin/staff')) {
        return <Navigate to="/admin/staff" replace />
    }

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
                onConfirm={() => signOut(auth)}
                onCancel={() => setSignOutOpen(false)}
            />
        </div>
    )
}
