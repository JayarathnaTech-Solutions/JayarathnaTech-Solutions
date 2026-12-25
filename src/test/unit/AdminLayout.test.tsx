import { describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { Route, Routes } from 'react-router'
import { AdminLayout } from '../../admin/AdminLayout'
import { useAuth } from '../../admin/AuthContext'
import { signOutAccount } from '../../lib/accounts'
import { buildStaffMember } from '../support/factories'
import { renderAtRoute } from '../support/render'
import type { StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/accounts', () => ({
    otherAccounts: jest.fn(() => []),
    switchAccount: jest.fn(),
    addAccount: jest.fn(),
    signOutAccount: jest.fn(),
}))

const renderLayout = (role: StaffRole, route: string) => {
    jest.mocked(useAuth).mockReturnValue({
        user: {} as User,
        staff: buildStaffMember({ role, name: 'Amaya Perera' }),
    })

    return renderAtRoute(
        <Routes>
            <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<p>Dashboard page</p>} />
                <Route path="quotes" element={<p>Quotes page</p>} />
                <Route path="staff" element={<p>Staff page</p>} />
                <Route path="work" element={<p>Work page</p>} />
                <Route path="*" element={<p>Some other page</p>} />
            </Route>
        </Routes>,
        route,
    )
}

const linkNames = (container: HTMLElement) =>
    within(container)
        .getAllByRole('link')
        .map((link) => link.textContent)

describe('AdminLayout', () => {
    it('groups every page under a heading for admins', () => {
        renderLayout('admin', '/admin')

        const navigation = screen.getByRole('navigation', { name: 'Admin pages' })
        expect(linkNames(navigation)).toEqual([
            'Dashboard',
            'Projects',
            'Companies',
            'Testimonials',
            'Work',
            'Quotes',
            'Invoices',
            'Receipts',
            'Expenses',
            'Reports',
            'Customers',
            'Agreements',
            'Staff',
            'Settings',
        ])
        expect(within(navigation).getByRole('heading', { name: 'Accounts' })).toBeInTheDocument()
    })

    it.each([
        ['hr', '/admin/staff', ['Staff']],
        ['ceo', '/admin/work', ['Work', 'Quotes', 'Invoices', 'Receipts', 'Expenses', 'Reports', 'Customers', 'Staff']],
        ['developer', '/admin/work', ['Work']],
        ['qa', '/admin/work', ['Work']],
        ['uiux', '/admin/work', ['Work']],
        ['finance', '/admin/quotes', ['Quotes', 'Invoices', 'Receipts', 'Expenses', 'Reports', 'Customers']],
        [
            'editor',
            '/admin',
            ['Dashboard', 'Projects', 'Companies', 'Testimonials', 'Quotes', 'Agreements'],
        ],
    ] as const)('shows %s only the pages they can open', (role, route, expected) => {
        renderLayout(role, route)

        expect(linkNames(screen.getByRole('navigation', { name: 'Admin pages' }))).toEqual(expected)
    })

    it('leaves out the heading of a group with no pages for the role', () => {
        renderLayout('hr', '/admin/staff')

        expect(screen.queryByRole('heading', { name: 'Main menu' })).not.toBeInTheDocument()
    })

    it.each([
        ['hr', '/admin', 'Staff page'],
        ['finance', '/admin', 'Quotes page'],
        ['finance', '/admin/staff', 'Quotes page'],
        ['editor', '/admin/invoices', 'Dashboard page'],
        ['editor', '/admin/expenses', 'Dashboard page'],
        ['editor', '/admin/work', 'Dashboard page'],
        ['ceo', '/admin', 'Work page'],
        ['ceo', '/admin/settings', 'Work page'],
        // The router ignores case and a closing slash, so the guard has to as well.
        ['ceo', '/admin/Settings', 'Work page'],
        ['ceo', '/admin/', 'Work page'],
        ['ceo', '/admin/settings/', 'Work page'],
        ['developer', '/admin', 'Work page'],
        ['qa', '/admin/staff', 'Work page'],
        ['uiux', '/admin', 'Work page'],
    ] as const)('sends %s from %s to a page they can open', (role, route, expected) => {
        renderLayout(role, route)

        expect(screen.getByText(expected)).toBeInTheDocument()
    })

    it.each(['intern'] as const)('tells %s staff there is nothing for them here', (role) => {
        renderLayout(role, '/admin')

        expect(screen.getByRole('heading', { name: 'Nothing here for your role yet' })).toBeInTheDocument()
        expect(screen.queryByText('Dashboard page')).not.toBeInTheDocument()
    })

    it('shows the company logo in the sidebar', () => {
        renderLayout('admin', '/admin')

        expect(within(screen.getByRole('complementary')).getByRole('img', { name: 'JayarathnaTech Solutions' })).toBeInTheDocument()
    })

    it.each([
        ['/admin', 'Dashboard', 'Overview'],
        ['/admin/quotes', 'Dashboard', 'Quotes'],
    ])('shows where %s is in the breadcrumb', (route, parent, current) => {
        renderLayout('admin', route)

        const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
        expect(within(breadcrumb).getByText(parent)).toBeInTheDocument()
        expect(within(breadcrumb).getByText(current)).toHaveAttribute('aria-current', 'page')
    })

    it('focuses the page search with the keyboard shortcut', async () => {
        const user = userEvent.setup()
        renderLayout('admin', '/admin')

        await user.keyboard('{Control>}k{/Control}')

        expect(screen.getByRole('searchbox', { name: 'Search pages' })).toHaveFocus()
    })

    it('opens the first matching page on Enter', async () => {
        const user = userEvent.setup()
        renderLayout('admin', '/admin')

        await user.type(screen.getByRole('searchbox', { name: 'Search pages' }), 'quo{Enter}')

        expect(screen.getByText('Quotes page')).toBeInTheDocument()
    })

    // "st" is also inside "Testimonials", which comes earlier in the menu.
    it('puts pages that start with the search first', async () => {
        const user = userEvent.setup()
        renderLayout('admin', '/admin')

        await user.type(screen.getByRole('searchbox', { name: 'Search pages' }), 'st{Enter}')

        expect(screen.getByText('Staff page')).toBeInTheDocument()
    })

    it('does not offer a page the role cannot open', async () => {
        const user = userEvent.setup()
        renderLayout('editor', '/admin')

        await user.type(screen.getByRole('searchbox', { name: 'Search pages' }), 'settings')

        expect(screen.getByText('No pages found')).toBeInTheDocument()
    })

    it('asks before signing out', async () => {
        const user = userEvent.setup()
        renderLayout('admin', '/admin')

        await user.click(screen.getByRole('button', { name: 'Sign out' }))

        expect(screen.getByRole('dialog', { name: 'Sign out?' })).toBeInTheDocument()
        expect(signOutAccount).not.toHaveBeenCalled()
    })

    // The sticky sidebar is its own stacking layer: a dialog inside it is
    // painted under the header and the charts.
    it('opens the sign-out dialog outside the sidebar', async () => {
        const user = userEvent.setup()
        renderLayout('admin', '/admin')

        await user.click(screen.getByRole('button', { name: 'Sign out' }))

        expect(screen.getByRole('complementary')).not.toContainElement(screen.getByRole('dialog', { name: 'Sign out?' }))
    })
})
