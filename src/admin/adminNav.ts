import {
    Building2,
    ChartColumn,
    FileSignature,
    FileText,
    Folder,
    HandCoins,
    LayoutGrid,
    ListTodo,
    ReceiptText,
    Settings,
    Star,
    UserCog,
    Users,
    Wallet,
} from 'lucide-react'
import { WORK_ROLES } from '../lib/workFlow'
import type { IAdminNavGroup, IAdminNavItem, StaffRole } from '../types'

const CONTENT_ROLES: StaffRole[] = ['admin', 'editor']

/** The roles that keep the company's accounts. */
export const ACCOUNT_ROLES: StaffRole[] = ['admin', 'finance']

/** The CEO reads the accounts but changes nothing in them. */
const ACCOUNT_VIEWERS: StaffRole[] = [...ACCOUNT_ROLES, 'ceo']

export const canChangeAccounts = (role: StaffRole) => ACCOUNT_ROLES.includes(role)

/** Editors write quotes too, though not the rest of the accounts. */
export const canChangeQuotes = (role: StaffRole) => canChangeAccounts(role) || role === 'editor'

// Hiding a link is only for tidiness: AdminLayout's redirect and
// firestore.rules are what keep a role out of a page.
const navGroups: IAdminNavGroup[] = [
    {
        heading: 'Main menu',
        items: [
            { to: '/admin', label: 'Dashboard', end: true, visibleTo: CONTENT_ROLES, icon: LayoutGrid },
            { to: '/admin/projects', label: 'Projects', visibleTo: CONTENT_ROLES, icon: Folder },
            { to: '/admin/companies', label: 'Companies', visibleTo: CONTENT_ROLES, icon: Building2 },
            { to: '/admin/testimonials', label: 'Testimonials', visibleTo: CONTENT_ROLES, icon: Star },
            { to: '/admin/work', label: 'Work', visibleTo: WORK_ROLES, icon: ListTodo },
        ],
    },
    {
        heading: 'Accounts',
        items: [
            { to: '/admin/quotes', label: 'Quotes', visibleTo: ['admin', 'editor', 'finance', 'ceo'], icon: FileText },
            { to: '/admin/invoices', label: 'Invoices', visibleTo: ACCOUNT_VIEWERS, icon: ReceiptText },
            { to: '/admin/receipts', label: 'Receipts', visibleTo: ACCOUNT_VIEWERS, icon: HandCoins },
            { to: '/admin/expenses', label: 'Expenses', visibleTo: ACCOUNT_VIEWERS, icon: Wallet },
            { to: '/admin/reports', label: 'Reports', visibleTo: ACCOUNT_VIEWERS, icon: ChartColumn },
        ],
    },
    {
        heading: 'Customers',
        items: [
            { to: '/admin/customers', label: 'Customers', visibleTo: ACCOUNT_VIEWERS, icon: Users },
            { to: '/admin/agreements', label: 'Agreements', visibleTo: CONTENT_ROLES, icon: FileSignature },
        ],
    },
    {
        heading: 'Management',
        items: [
            { to: '/admin/staff', label: 'Staff', visibleTo: ['admin', 'hr', 'ceo'], icon: UserCog },
            { to: '/admin/settings', label: 'Settings', visibleTo: ['admin'], icon: Settings },
        ],
    },
]

export const navGroupsFor = (role: StaffRole): IAdminNavGroup[] =>
    navGroups
        .map((group) => ({ ...group, items: group.items.filter((item) => item.visibleTo.includes(role)) }))
        .filter((group) => group.items.length > 0)

export const navItemsFor = (role: StaffRole): IAdminNavItem[] => navGroupsFor(role).flatMap((group) => group.items)

/** The nav item a path belongs to. */
export const findNavItem = (pathname: string): IAdminNavItem | undefined => {
    // The router ignores case and a closing slash, so matching strictly would
    // open a page to roles that aren't listed for it.
    const path = pathname.toLowerCase().replace(/\/+$/, '')
    return navGroups.flatMap((group) => group.items).find((item) => (item.end ? path === item.to : path.startsWith(item.to)))
}

export const roleLabels: Record<StaffRole, string> = {
    admin: 'Admin',
    ceo: 'CEO',
    finance: 'Finance',
    editor: 'Editor',
    developer: 'Developer',
    hr: 'HR',
    qa: 'QA',
    intern: 'Intern',
    uiux: 'UI/UX',
}
