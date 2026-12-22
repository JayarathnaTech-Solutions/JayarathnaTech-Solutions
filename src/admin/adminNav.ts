import {
    Building2,
    ClipboardList,
    FileSignature,
    FileText,
    Folder,
    LayoutGrid,
    Mail,
    Settings,
    Star,
    UserCog,
    Users,
} from 'lucide-react'
import type { IAdminNavGroup, IAdminNavItem, StaffRole } from '../types'

const CONTENT_ROLES: StaffRole[] = ['admin', 'editor']

// Hiding a link is only for tidiness: AdminLayout's redirects and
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
        heading: 'Sales',
        items: [
            { to: '/admin/quotes', label: 'Quotes', visibleTo: CONTENT_ROLES, icon: FileText },
            { to: '/admin/agreements', label: 'Agreements', visibleTo: CONTENT_ROLES, icon: FileSignature },
            { to: '/admin/inbox', label: 'Messages', visibleTo: CONTENT_ROLES, icon: Mail },
        ],
    },
    {
        heading: 'Customers',
        items: [
            { to: '/admin/customers', label: 'Customers', visibleTo: ['admin'], icon: Users },
            {
                to: '/admin/engagements',
                label: 'Engagements',
                visibleTo: ['admin', 'developer', 'qa', 'intern', 'uiux'],
                icon: ClipboardList,
            },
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

/** The nav item a path belongs to; `/admin/engagements/abc` belongs to Engagements. */
export const findNavItem = (pathname: string): IAdminNavItem | undefined =>
    navGroups
        .flatMap((group) => group.items)
        .find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)))

export const roleLabels: Record<StaffRole, string> = {
    admin: 'Admin',
    editor: 'Editor',
    developer: 'Developer',
    hr: 'HR',
    qa: 'QA',
    intern: 'Intern',
    uiux: 'UI/UX',
}
