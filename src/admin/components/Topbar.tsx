import { Link, useLocation } from 'react-router'
import { Bell, ChevronRight, Menu, Monitor, X } from 'lucide-react'
import { SITE_URL } from '../../lib/siteInfo'
import { findNavItem, navItemsFor } from '../adminNav'
import { PageSearch } from './PageSearch'
import type { StaffMember, StaffRole } from '../../types'

interface TopbarProps {
    staff: StaffMember
    mobileNavOpen: boolean
    onMenuClick: () => void
}

const iconButtonClass =
    'flex size-8 shrink-0 items-center justify-center rounded-lg border border-admin-line-strong bg-admin-raised text-admin-body transition-colors duration-200 hover:text-white'

const Breadcrumb = ({ role }: { role: StaffRole }) => {
    const { pathname } = useLocation()
    const [home] = navItemsFor(role)
    const current = findNavItem(pathname)
    const currentLabel = !current || current.to === '/admin' ? 'Overview' : current.label

    return (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
            {home && home.label !== currentLabel && (
                <>
                    <Link to={home.to} className="text-admin-body transition-colors duration-200 hover:text-white">
                        {home.label}
                    </Link>
                    <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-admin-label" />
                </>
            )}
            <span aria-current="page" className="truncate font-medium text-admin-accent">
                {currentLabel}
            </span>
        </nav>
    )
}

export const Topbar = ({ staff, mobileNavOpen, onMenuClick }: TopbarProps) => (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-admin-line bg-admin-surface px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
            <button
                type="button"
                onClick={onMenuClick}
                aria-label="Toggle navigation"
                aria-expanded={mobileNavOpen}
                className={`md:hidden ${iconButtonClass}`}
            >
                {mobileNavOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            </button>
            <Breadcrumb role={staff.role} />
        </div>

        <div className="flex items-center gap-2">
            <PageSearch role={staff.role} />
            {navItemsFor(staff.role).some((item) => item.to === '/admin/inbox') && (
                <Link to="/admin/inbox" aria-label="Messages" title="Messages" className={iconButtonClass}>
                    <Bell size={16} strokeWidth={1.75} aria-hidden="true" />
                </Link>
            )}
            <a
                href={SITE_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="Open the public website"
                title="Open the public website"
                className={iconButtonClass}
            >
                <Monitor size={16} strokeWidth={1.75} aria-hidden="true" />
            </a>
            <span
                aria-hidden="true"
                className="ml-1 flex size-9 shrink-0 rounded-full bg-linear-to-br from-admin-accent to-admin-warning p-0.5"
            >
                <span className="flex size-full items-center justify-center rounded-full bg-admin-surface text-xs font-bold text-white">
                    {staff.name.charAt(0).toUpperCase() || '?'}
                </span>
            </span>
        </div>
    </header>
)
