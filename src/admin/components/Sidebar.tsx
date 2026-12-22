import { NavLink } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { LogOut } from 'lucide-react'
import { useEscapeKey } from '../../lib/useEscapeKey'
import { adminLabelClass } from '../../lib/ui'
import { navGroupsFor, roleLabels } from '../adminNav'
import type { IAdminNavItem, StaffMember } from '../../types'

interface NavItemProps {
    item: IAdminNavItem
    onNavigate?: () => void
}

interface SidebarProps {
    staff: StaffMember
    onSignOut: () => void
}

interface SidebarContentProps extends SidebarProps {
    onNavigate?: () => void
}

interface MobileNavDrawerProps extends SidebarProps {
    open: boolean
    onClose: () => void
}

const NavItem = ({ item: { to, end, label, icon: Icon }, onNavigate }: NavItemProps) => (
    <NavLink
        to={to}
        end={end}
        onClick={onNavigate}
        className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-200 ease-in-out ${
                isActive
                    ? 'bg-admin-accent/15 text-admin-accent'
                    : 'text-admin-body hover:bg-admin-raised hover:text-white'
            }`
        }
    >
        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
        {label}
    </NavLink>
)

const ProfileCard = ({ staff, onSignOut }: SidebarProps) => (
    <div className="mt-auto flex items-center gap-2.5 rounded-xl border border-admin-line-strong bg-admin-raised p-2.5">
        <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-admin-accent text-xs font-bold text-admin-bg"
        >
            {staff.name.charAt(0).toUpperCase() || '?'}
        </span>
        <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{staff.name}</p>
            <span className="mt-0.5 inline-block rounded-full bg-admin-accent/15 px-1.5 py-px text-[10px] font-bold text-admin-accent-light">
                {roleLabels[staff.role]}
            </span>
        </div>
        <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-admin-body transition-colors duration-200 hover:bg-admin-line-strong hover:text-white"
        >
            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
    </div>
)

const SidebarContent = ({ staff, onSignOut, onNavigate }: SidebarContentProps) => (
    <>
        <div className="flex h-14 shrink-0 items-center gap-2.5 px-2.5">
            <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-lg bg-admin-accent text-sm font-bold text-admin-bg"
            >
                JT
            </span>
            <span className="text-sm font-semibold text-white">JayarathnaTech</span>
        </div>
        <nav aria-label="Admin pages" className="mt-2 mb-6 space-y-5">
            {navGroupsFor(staff.role).map((group) => (
                <div key={group.heading}>
                    <h2 className={`px-2.5 pb-1.5 ${adminLabelClass}`}>{group.heading}</h2>
                    <div className="space-y-0.5">
                        {group.items.map((item) => (
                            <NavItem key={item.to} item={item} onNavigate={onNavigate} />
                        ))}
                    </div>
                </div>
            ))}
        </nav>
        <ProfileCard staff={staff} onSignOut={onSignOut} />
    </>
)

const panelClass = 'w-56 flex-col overflow-y-auto border-r border-[#333333] bg-admin-surface px-3 pb-3'

export const Sidebar = ({ staff, onSignOut }: SidebarProps) => (
    <aside className={`sticky top-0 hidden h-screen shrink-0 md:flex ${panelClass}`}>
        <SidebarContent staff={staff} onSignOut={onSignOut} />
    </aside>
)

export const MobileNavDrawer = ({ staff, open, onClose, onSignOut }: MobileNavDrawerProps) => {
    useEscapeKey(open, onClose)

    return (
        <AnimatePresence>
            {open && (
                <>
                    <motion.div
                        className="fixed inset-0 z-40 bg-black/60 md:hidden"
                        onClick={onClose}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    />
                    <motion.aside
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation"
                        className={`fixed inset-y-0 left-0 z-50 flex md:hidden ${panelClass}`}
                        initial={{ x: '-100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '-100%' }}
                        transition={{ duration: 0.2, ease: 'easeInOut' }}
                    >
                        <SidebarContent staff={staff} onSignOut={onSignOut} onNavigate={onClose} />
                    </motion.aside>
                </>
            )}
        </AnimatePresence>
    )
}
