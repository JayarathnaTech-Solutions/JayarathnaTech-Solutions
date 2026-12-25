import {
    Building2,
    ChartColumn,
    FileSignature,
    FileText,
    Folder,
    HandCoins,
    LayoutGrid,
    ReceiptText,
    Settings,
    Star,
    UserCog,
    Users,
    Wallet,
} from 'lucide-react'
import type { IAdminNavGroup, IAdminNavItem, StaffRole } from '../types'

const CONTENT_ROLES: StaffRole[] = ['admin', 'editor']

/** The roles that keep the company's accounts. */
export const ACCOUNT_ROLES: StaffRole[] = ['admin', 'finance']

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
        ],
    },
    {
        heading: 'Accounts',
        items: [
            { to: '/admin/quotes', label: 'Quotes', visibleTo: ['admin', 'editor', 'finance'], icon: FileText },
            { to: '/admin/invoices', label: 'Invoices', visibleTo: ACCOUNT_ROLES, icon: ReceiptText },
            { to: '/admin/receipts', label: 'Receipts', visibleTo: ACCOUNT_ROLES, icon: HandCoins },
            { to: '/admin/expenses', label: 'Expenses', visibleTo: ACCOUNT_ROLES, icon: Wallet },
            { to: '/admin/reports', label: 'Reports', visibleTo: ACCOUNT_ROLES, icon: ChartColumn },
        ],
    },
    {
        heading: 'Customers',
        items: [
            { to: '/admin/customers', label: 'Customers', visibleTo: ACCOUNT_ROLES, icon: Users },
            { to: '/admin/agreements', label: 'Agreements', visibleTo: CONTENT_ROLES, icon: FileSignature },
        ],
    },
    {
        heading: 'Management',
        items: [
            { to: '/admin/staff', label: 'Staff', visibleTo: ['admin', 'hr'], icon: UserCog },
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
export const findNavItem = (pathname: string): IAdminNavItem | undefined =>
    navGroups
        .flatMap((group) => group.items)
        .find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)))

export const roleLabels: Record<StaffRole, string> = {
    admin: 'Admin',
    finance: 'Finance',
    editor: 'Editor',
    developer: 'Developer',
    hr: 'HR',
    qa: 'QA',
    intern: 'Intern',
    uiux: 'UI/UX',
}
