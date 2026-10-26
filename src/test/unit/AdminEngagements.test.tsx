import { describe, expect, it, jest } from '@jest/globals'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { User } from 'firebase/auth'
import { deleteDoc, getDocs, updateDoc } from 'firebase/firestore'
import { AdminEngagements } from '../../admin/pages/Engagements'
import { useAuth } from '../../admin/AuthContext'
import { buildEngagement, buildStaffMember } from '../support/factories'
import { engagementsSnapshot } from '../support/firestoreFakes'
import { renderAtRoute } from '../support/render'
import type { StaffRole } from '../../types'

jest.mock('../../admin/AuthContext', () => ({
    ...jest.requireActual<typeof import('../../admin/AuthContext')>('../../admin/AuthContext'),
    useAuth: jest.fn(),
}))

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    deleteDoc: jest.fn(),
    getDocs: jest.fn(),
    updateDoc: jest.fn(),
}))

const mockedUseAuth = jest.mocked(useAuth)
const mockedGetDocs = jest.mocked(getDocs)
const mockedUpdateDoc = jest.mocked(updateDoc)
const mockedDeleteDoc = jest.mocked(deleteDoc)

const signInAs = (role: StaffRole) =>
    mockedUseAuth.mockReturnValue({ user: {} as User, staff: buildStaffMember({ role }) })

// Mounted under its real path so a click that falls through to the row's
// "open the detail page" navigation unmounts the list and fails the test.
const renderEngagements = () =>
    renderAtRoute(<AdminEngagements />, '/admin/engagements', '/admin/engagements')

const openEditPanel = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await user.click(await screen.findByRole('button', { name: `Edit ${title}` }))
    return screen.getByRole('dialog', { name: 'Edit Engagement' })
}

const openDeleteDialog = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await user.click(await screen.findByRole('button', { name: `Delete ${title}` }))
    return screen.getByRole('dialog', { name: 'Delete engagement?' })
}

describe('AdminEngagements', () => {
    it('gives Admins an edit and a delete action for each engagement', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))

        renderEngagements()

        expect(await screen.findByRole('button', { name: 'Edit Driveagrame' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Delete Driveagrame' })).toBeInTheDocument()
    })

    it('hides the edit and delete actions from assigned team members', async () => {
        signInAs('developer')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))

        renderEngagements()

        expect(await screen.findByText('Driveagrame')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Edit Driveagrame' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Delete Driveagrame' })).not.toBeInTheDocument()
    })

    it('opens the edit panel with the engagement\'s current details', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(
            engagementsSnapshot([buildEngagement({ title: 'Driveagrame', description: 'Photo sharing app' })]),
        )
        const user = userEvent.setup()
        renderEngagements()

        const panel = await openEditPanel(user, 'Driveagrame')

        expect(within(panel).getByLabelText('Title')).toHaveValue('Driveagrame')
        expect(within(panel).getByLabelText('Description')).toHaveValue('Photo sharing app')
    })

    it('saves the changed title and description', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ id: 'eng1', title: 'Driveagrame' })]))
        mockedUpdateDoc.mockResolvedValue(undefined)
        const user = userEvent.setup()
        renderEngagements()
        const panel = await openEditPanel(user, 'Driveagrame')
        await user.clear(within(panel).getByLabelText('Title'))
        await user.type(within(panel).getByLabelText('Title'), '  Driveagrame v2  ')
        await user.type(within(panel).getByLabelText('Description'), 'Photo sharing app')

        await user.click(within(panel).getByRole('button', { name: 'Save Changes' }))

        expect(mockedUpdateDoc).toHaveBeenCalledWith(
            expect.objectContaining({ path: 'engagements/eng1' }),
            expect.objectContaining({ title: 'Driveagrame v2', description: 'Photo sharing app' }),
        )
    })

    it('closes the panel and shows the new title once saved', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedUpdateDoc.mockImplementation(async () => {
            mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame v2' })]))
        })
        const user = userEvent.setup()
        renderEngagements()
        const panel = await openEditPanel(user, 'Driveagrame')
        await user.clear(within(panel).getByLabelText('Title'))
        await user.type(within(panel).getByLabelText('Title'), 'Driveagrame v2')

        await user.click(within(panel).getByRole('button', { name: 'Save Changes' }))

        expect(await screen.findByRole('button', { name: 'Edit Driveagrame v2' })).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit Engagement' })).not.toBeInTheDocument())
    })

    // `required` lets whitespace through, and the save trims it to nothing.
    it('refuses a title that is only spaces', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        const user = userEvent.setup()
        renderEngagements()
        const panel = await openEditPanel(user, 'Driveagrame')
        await user.clear(within(panel).getByLabelText('Title'))
        await user.type(within(panel).getByLabelText('Title'), '   ')

        await user.click(within(panel).getByRole('button', { name: 'Save Changes' }))

        expect(within(panel).getByLabelText('Title')).toHaveAccessibleErrorMessage('Enter a title.')
        expect(mockedUpdateDoc).not.toHaveBeenCalled()
    })

    it('keeps the panel open with an error when the save fails', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedUpdateDoc.mockRejectedValue(new Error('permission-denied'))
        const user = userEvent.setup()
        renderEngagements()
        const panel = await openEditPanel(user, 'Driveagrame')

        await user.click(within(panel).getByRole('button', { name: 'Save Changes' }))

        expect(await within(panel).findByText(/something went wrong/i)).toBeInTheDocument()
        expect(within(panel).getByRole('button', { name: 'Save Changes' })).toBeEnabled()
    })

    it('saves once when Save is double-clicked', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedUpdateDoc.mockReturnValue(new Promise(() => {}))
        const user = userEvent.setup()
        renderEngagements()
        const panel = await openEditPanel(user, 'Driveagrame')

        await user.dblClick(within(panel).getByRole('button', { name: 'Save Changes' }))

        expect(mockedUpdateDoc).toHaveBeenCalledTimes(1)
    })

    it('asks for confirmation before deleting', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        const user = userEvent.setup()
        renderEngagements()

        await user.click(await screen.findByRole('button', { name: 'Delete Driveagrame' }))

        expect(screen.getByRole('dialog', { name: 'Delete engagement?' })).toHaveTextContent('Driveagrame')
        expect(mockedDeleteDoc).not.toHaveBeenCalled()
    })

    it('deletes the engagement once confirmed', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ id: 'eng1', title: 'Driveagrame' })]))
        mockedDeleteDoc.mockResolvedValue(undefined)
        const user = userEvent.setup()
        renderEngagements()
        const dialog = await openDeleteDialog(user, 'Driveagrame')

        await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

        expect(mockedDeleteDoc).toHaveBeenCalledWith(expect.objectContaining({ path: 'engagements/eng1' }))
    })

    it('removes the deleted engagement from the list', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedDeleteDoc.mockImplementation(async () => {
            mockedGetDocs.mockResolvedValue(engagementsSnapshot([]))
        })
        const user = userEvent.setup()
        renderEngagements()
        const dialog = await openDeleteDialog(user, 'Driveagrame')

        await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

        expect(await screen.findByText('No engagements yet.')).toBeInTheDocument()
    })

    it('keeps the engagement when the delete is cancelled', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        const user = userEvent.setup()
        renderEngagements()
        const dialog = await openDeleteDialog(user, 'Driveagrame')

        await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

        expect(mockedDeleteDoc).not.toHaveBeenCalled()
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete engagement?' })).not.toBeInTheDocument())
    })

    it('says so when the delete fails', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedDeleteDoc.mockRejectedValue(new Error('permission-denied'))
        const user = userEvent.setup()
        renderEngagements()
        const dialog = await openDeleteDialog(user, 'Driveagrame')

        await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t delete "Driveagrame"')
        expect(screen.getByRole('button', { name: 'Edit Driveagrame' })).toBeInTheDocument()
    })

    it('deletes once when Delete is double-clicked', async () => {
        signInAs('admin')
        mockedGetDocs.mockResolvedValue(engagementsSnapshot([buildEngagement({ title: 'Driveagrame' })]))
        mockedDeleteDoc.mockReturnValue(new Promise(() => {}))
        const user = userEvent.setup()
        renderEngagements()
        const dialog = await openDeleteDialog(user, 'Driveagrame')

        await user.dblClick(within(dialog).getByRole('button', { name: 'Delete' }))

        expect(mockedDeleteDoc).toHaveBeenCalledTimes(1)
    })
})
