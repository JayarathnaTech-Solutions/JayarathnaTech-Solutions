import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { getDocs } from 'firebase/firestore'
import { useAuth } from '../../admin/AuthContext'
import { AdminWork } from '../../admin/pages/Work'
import { useWork } from '../../lib/useWork'
import { createWork, deleteWork, moveWork, updateWork } from '../../lib/work'
import { buildStaffMember, buildWorkItem } from '../support/factories'
import { renderAtRoute } from '../support/render'
import type { IWorkItem, StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('../../lib/useWork', () => ({ useWork: jest.fn() }))
jest.mock('../../lib/useAgentTeam', () => ({
    useAgentTeam: () => ({ jobs: [], limits: null, error: false, retry: () => {} }),
}))
jest.mock('../../lib/work', () => ({
    loadWork: jest.fn(),
    createWork: jest.fn(),
    updateWork: jest.fn(),
    moveWork: jest.fn(),
    deleteWork: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    getDocs: jest.fn(),
}))

const ME = 'me@example.com'
const reload = jest.fn(async () => undefined)

const signInAs = (role: StaffRole) =>
    jest.mocked(useAuth).mockReturnValue({ user: {} as User, staff: buildStaffMember({ role, email: ME, name: 'Me' }) })

const storeWork = (items: IWorkItem[] | null, error = false) =>
    jest.mocked(useWork).mockReturnValue({ items, error, reload })

const storeStaff = () =>
    jest.mocked(getDocs).mockResolvedValue({
        docs: [
            buildStaffMember({ id: 'dev@example.com', email: 'dev@example.com', name: 'Dev', role: 'developer' }),
            buildStaffMember({ id: 'ashen-perera', email: '', name: 'No Login', role: 'developer' }),
        ].map(({ id, ...data }) => ({ id, data: () => data })),
    } as never)

const renderWork = () => renderAtRoute(<AdminWork />, '/admin/work')

const mine = buildWorkItem({ id: 'mine', title: 'My task', assignee: ME, assigneeName: 'Me' })
const theirs = buildWorkItem({ id: 'theirs', title: 'Their bug', kind: 'bug', severity: 'major', project: 'Ticketing' })
const finished = buildWorkItem({ id: 'finished', title: 'Old task', status: 'done', assignee: ME })

const titles = () => screen.queryAllByRole('article').map((card) => card.getAttribute('aria-label'))

const openNew = async (user: ReturnType<typeof userEvent.setup>) => {
    renderWork()
    await user.click(screen.getByRole('button', { name: 'New' }))
    return within(screen.getByRole('dialog'))
}

describe('AdminWork', () => {
    beforeEach(() => {
        signInAs('developer')
        storeWork([mine, theirs, finished])
        storeStaff()
        jest.mocked(createWork).mockResolvedValue(undefined)
        jest.mocked(updateWork).mockResolvedValue(undefined)
        jest.mocked(moveWork).mockResolvedValue(undefined)
        jest.mocked(deleteWork).mockResolvedValue(undefined)
    })

    it.each(['developer', 'qa', 'uiux'] as const)('opens on their own open items for %s', (role) => {
        signInAs(role)

        renderWork()

        expect(titles()).toEqual(['My task'])
    })

    it.each(['admin', 'ceo'] as const)('opens on all open items for %s', (role) => {
        signInAs(role)

        renderWork()

        expect(titles()).toEqual(['My task', 'Their bug'])
    })

    it('shows everyone’s items on All', async () => {
        const user = userEvent.setup()
        renderWork()

        await user.click(screen.getByRole('button', { name: 'All' }))

        expect(titles()).toEqual(['My task', 'Their bug'])
    })

    it('keeps finished items behind Done', async () => {
        const user = userEvent.setup()
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Done' }))

        expect(titles()).toEqual(['Old task'])
    })

    it.each([
        ['Kind', 'bug'],
        ['Project', 'Ticketing'],
    ])('filters by %s', async (label, value) => {
        const user = userEvent.setup()
        signInAs('admin')
        renderWork()

        await user.selectOptions(screen.getByLabelText(label), value)

        expect(titles()).toEqual(['Their bug'])
    })

    it('says when nothing is assigned to them', () => {
        storeWork([theirs])

        renderWork()

        expect(screen.getByText('Nothing here.')).toBeInTheDocument()
    })

    it('shows loading until the list arrives', () => {
        storeWork(null)

        renderWork()

        expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    })

    it('tries again after a failed load', async () => {
        const user = userEvent.setup()
        storeWork(null, true)
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Try again' }))

        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('shows the note, details and a safe link', () => {
        storeWork([{ ...mine, note: 'Fix the header', details: 'Do the thing', link: 'https://example.com/pr' }])

        renderWork()

        expect(screen.getByText('Fix the header')).toBeInTheDocument()
        expect(screen.getByText('Do the thing')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Open link' })).toHaveAttribute('rel', 'noreferrer')
        expect(screen.getByRole('link', { name: 'Open link' })).toHaveAttribute('target', '_blank')
    })

    it('does not link an address that is not https', () => {
        storeWork([{ ...mine, link: 'javascript:alert(1)' }])

        renderWork()

        expect(screen.queryByRole('link', { name: 'Open link' })).not.toBeInTheDocument()
    })

    it('takes a step straight away', async () => {
        const user = userEvent.setup()
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Start' }))

        expect(moveWork).toHaveBeenCalledWith(mine, expect.objectContaining({ to: 'doing' }), expect.objectContaining({ email: ME }), '')
    })

    it('asks for a reason before sending back', async () => {
        const user = userEvent.setup()
        signInAs('qa')
        storeWork([{ ...mine, status: 'review' }])
        renderWork()
        await user.click(screen.getByRole('button', { name: 'Fail' }))
        await user.type(screen.getByLabelText('Reason'), ' Button is broken ')

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fail' }))

        expect(moveWork).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ to: 'todo' }), expect.anything(), 'Button is broken')
    })

    it('does not send back without a reason', async () => {
        const user = userEvent.setup()
        signInAs('qa')
        storeWork([{ ...mine, status: 'review' }])
        renderWork()
        await user.click(screen.getByRole('button', { name: 'Fail' }))

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fail' }))

        expect(screen.getByRole('alert')).toHaveTextContent('Say why.')
        expect(moveWork).not.toHaveBeenCalled()
    })

    it('does not take a step twice', async () => {
        const user = userEvent.setup()
        jest.mocked(moveWork).mockReturnValue(new Promise(() => {}))
        renderWork()

        await user.dblClick(screen.getByRole('button', { name: 'Start' }))

        expect(moveWork).toHaveBeenCalledTimes(1)
    })

    it('says when a step could not be saved', async () => {
        const user = userEvent.setup()
        jest.mocked(moveWork).mockRejectedValue(new Error('offline'))
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Start' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save')
    })

    it('adds a task for themselves', async () => {
        const user = userEvent.setup()
        const form = await openNew(user)
        await user.type(form.getByLabelText('Title'), 'Write tests')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(createWork).toHaveBeenCalledWith(
            {
                kind: 'task', title: 'Write tests', project: '', details: '', link: '', severity: '',
                version: '', rollback: '', assignee: ME, assigneeName: 'Me',
            },
            expect.objectContaining({ email: ME }),
        )
    })

    it('needs a title', async () => {
        const user = userEvent.setup()
        const form = await openNew(user)

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(form.getByRole('alert')).toHaveTextContent('Enter a title.')
        expect(createWork).not.toHaveBeenCalled()
    })

    it('takes only https links', async () => {
        const user = userEvent.setup()
        const form = await openNew(user)
        await user.selectOptions(form.getByLabelText('Kind'), 'design')
        await user.type(form.getByLabelText('Title'), 'Home page')
        await user.type(form.getByLabelText('Link (optional)'), 'http://example.com')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(form.getByRole('alert')).toHaveTextContent('https://')
        expect(createWork).not.toHaveBeenCalled()
    })

    it.each([
        ['task', []],
        ['bug', ['Severity']],
        ['design', ['Link (optional)']],
        ['release', ['Version', 'How to go back', 'Link (optional)']],
    ])('asks only for what a %s needs', async (kind, expected) => {
        const user = userEvent.setup()
        const form = await openNew(user)

        await user.selectOptions(form.getByLabelText('Kind'), kind)

        const shown = ['Severity', 'Version', 'How to go back', 'Link (optional)'].filter((label) => form.queryByLabelText(label))
        expect(shown.sort()).toEqual([...expected].sort())
    })

    it('keeps the form and says so when the save fails', async () => {
        const user = userEvent.setup()
        jest.mocked(createWork).mockRejectedValue(new Error('offline'))
        const form = await openNew(user)
        await user.type(form.getByLabelText('Title'), 'Write tests')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(await form.findByRole('alert')).toHaveTextContent('Couldn’t save')
        expect(form.getByLabelText('Title')).toHaveValue('Write tests')
    })

    it('does not let a developer choose who does it', async () => {
        const user = userEvent.setup()

        const form = await openNew(user)

        expect(form.queryByLabelText('Assignee')).not.toBeInTheDocument()
        expect(getDocs).not.toHaveBeenCalled()
    })

    it('lets the ceo give it to staff who can sign in', async () => {
        const user = userEvent.setup()
        signInAs('ceo')
        const form = await openNew(user)
        await form.findByRole('option', { name: 'Dev' })
        await user.type(form.getByLabelText('Title'), 'Write tests')
        await user.selectOptions(form.getByLabelText('Assignee'), 'dev@example.com')

        await user.click(form.getByRole('button', { name: 'Save' }))

        expect(form.queryByRole('option', { name: 'No Login' })).not.toBeInTheDocument()
        expect(createWork).toHaveBeenCalledWith(
            expect.objectContaining({ assignee: 'dev@example.com', assigneeName: 'Dev' }),
            expect.anything(),
        )
    })

    it('saves an edit', async () => {
        const user = userEvent.setup()
        renderWork()
        await user.click(screen.getByRole('button', { name: 'Edit My task' }))
        await user.type(screen.getByLabelText('Title'), ' today')

        await user.click(screen.getByRole('button', { name: 'Save' }))

        expect(updateWork).toHaveBeenCalledWith('mine', expect.objectContaining({ title: 'My task today', assignee: ME }))
    })

    it('lets the admin change who has an item in review, but not its content', async () => {
        const user = userEvent.setup()
        signInAs('admin')
        storeWork([{ ...mine, status: 'review' }])
        renderWork()

        await user.click(screen.getByRole('button', { name: 'Edit My task' }))

        expect(screen.getByLabelText('Title')).toBeDisabled()
        expect(screen.getByLabelText('Assignee')).toBeEnabled()
    })

    it('offers delete to the admin only', () => {
        signInAs('ceo')

        renderWork()

        expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
    })

    it('deletes after confirming', async () => {
        const user = userEvent.setup()
        signInAs('admin')
        renderWork()
        await user.click(screen.getByRole('button', { name: 'Delete My task' }))

        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))

        expect(deleteWork).toHaveBeenCalledWith('mine')
    })
})
