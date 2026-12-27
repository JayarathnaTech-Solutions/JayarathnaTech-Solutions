import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDoc, getDocs, updateDoc } from 'firebase/firestore'
import { AdminProjects } from '../../admin/pages/Projects'
import { uploadImage } from '../../lib/cloudinary'
import type { Project } from '../../types'
import { buildProject, buildScreenshot } from '../support/factories'
import { renderAtRoute } from '../support/render'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    addDoc: jest.fn(),
    updateDoc: jest.fn(),
    getDocs: jest.fn(),
}))

jest.mock('../../lib/cloudinary', () => ({
    ...jest.requireActual<typeof import('../../lib/cloudinary')>('../../lib/cloudinary'),
    uploadImage: jest.fn(),
}))

const mockedAddDoc = jest.mocked(addDoc)
const mockedUpdateDoc = jest.mocked(updateDoc)
const mockedGetDocs = jest.mocked(getDocs)
const mockedUpload = jest.mocked(uploadImage)

const SHOTS = [
    buildScreenshot({ url: 'https://example.com/w1.png', caption: 'First' }),
    buildScreenshot({ url: 'https://example.com/m1.png', view: 'mobile', caption: 'Phone' }),
    buildScreenshot({ url: 'https://example.com/w2.png', caption: 'Second' }),
]

const openForm = async (project?: Project) => {
    const { id, ...data } = project ?? buildProject()
    mockedGetDocs.mockResolvedValue({ docs: project ? [{ id, data: () => data }] : [] } as never)
    const user = userEvent.setup()
    renderAtRoute(<AdminProjects />)
    await user.click(await screen.findByRole('button', { name: project ? `Edit ${data.title}` : 'Add Project' }))
    return user
}

const webGroup = () => screen.getByRole('group', { name: 'Web screenshots' })
const mobileGroup = () => screen.getByRole('group', { name: 'Mobile screenshots' })
const webInput = () => screen.getByTestId('web-screenshot-files')
const save = () => screen.getByRole('button', { name: 'Save Project' })
const captions = () => within(webGroup()).queryAllByRole('textbox').map((input) => (input as HTMLInputElement).value)
const savedData = () => mockedUpdateDoc.mock.calls[0][1] as unknown as Partial<Project>
const png = (name: string) => new File(['x'], name, { type: 'image/png' })

describe('AdminProjects screenshots', () => {
    beforeEach(() => {
        mockedAddDoc.mockReset()
        mockedUpdateDoc.mockReset()
        mockedGetDocs.mockReset()
        mockedUpload.mockReset()
        mockedUpload.mockImplementation(async (file) => `https://example.com/${file.name}`)
    })

    it('saves several picked files in the order picked, with their view and caption', async () => {
        const user = await openForm(buildProject())
        await user.upload(webInput(), [png('a.png'), png('b.png')])
        await user.type(screen.getByRole('textbox', { name: 'Caption for web screenshot 2' }), 'Vehicles')

        await user.click(save())

        expect(savedData().screenshots).toEqual([
            { url: 'https://example.com/a.png', view: 'web', caption: '' },
            { url: 'https://example.com/b.png', view: 'web', caption: 'Vehicles' },
        ])
    })

    it('saves dropped files under the group they were dropped on', async () => {
        const user = await openForm(buildProject())
        await act(async () => {
            fireEvent.drop(within(mobileGroup()).getByRole('button', { name: /add mobile/i }), {
                dataTransfer: { files: [png('m.png')] },
            })
        })

        await user.click(save())

        expect(savedData().screenshots).toEqual([{ url: 'https://example.com/m.png', view: 'mobile', caption: '' }])
    })

    it('shows progress and waits for uploads before saving', async () => {
        mockedUpload.mockImplementation((_file, onProgress) => {
            onProgress?.(40)
            return new Promise(() => {})
        })
        const user = await openForm(buildProject())

        await user.upload(webInput(), png('a.png'))

        expect(within(webGroup()).getByRole('progressbar', { name: 'a.png' })).toHaveAttribute('aria-valuenow', '40')
        expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled()
    })

    it('leaves out a picture removed while it was uploading', async () => {
        let finish: (url: string) => void = () => {}
        mockedUpload.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
        const user = await openForm(buildProject({ screenshots: SHOTS }))
        await user.upload(webInput(), png('a.png'))
        await user.click(screen.getByRole('button', { name: 'Remove web screenshot 3' }))
        await act(async () => finish('https://example.com/a.png'))

        await user.click(save())

        expect(savedData()).not.toHaveProperty('screenshots')
    })

    it('names the file that failed and saves the others', async () => {
        mockedUpload.mockImplementation(async (file) => {
            if (file.name === 'bad.png') throw new Error('network')
            return `https://example.com/${file.name}`
        })
        const user = await openForm(buildProject())
        await user.upload(webInput(), [png('bad.png'), png('good.png')])
        expect(within(webGroup()).getByRole('alert')).toHaveTextContent('bad.png: upload failed')

        await user.click(save())

        expect(savedData().screenshots?.map((shot) => shot.url)).toEqual(['https://example.com/good.png'])
    })

    it('shows the name of a failed file once', async () => {
        mockedUpload.mockRejectedValue(new Error('network'))
        const user = await openForm(buildProject())

        await user.upload(webInput(), png('bad.png'))

        expect(within(webGroup()).getAllByText(/bad\.png/)).toHaveLength(1)
    })

    it('refuses a dropped file that is not a picture', async () => {
        await openForm(buildProject())

        await act(async () => {
            fireEvent.drop(within(webGroup()).getByRole('button', { name: /add web/i }), {
                dataTransfer: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] },
            })
        })

        expect(within(webGroup()).getByRole('alert')).toHaveTextContent('notes.pdf: not a picture')
        expect(mockedUpload).not.toHaveBeenCalled()
    })

    it('uploads no more than 24 pictures in all and says how many were left out', async () => {
        const full = Array.from({ length: 23 }, (_, index) => buildScreenshot({ url: `https://example.com/${index}.png` }))
        const user = await openForm(buildProject({ screenshots: full }))

        await user.upload(webInput(), [png('a.png'), png('b.png'), png('c.png')])

        expect(mockedUpload).toHaveBeenCalledTimes(1)
        expect(screen.getByText(/at most 24 screenshots. 2 files were not added/)).toBeInTheDocument()
    })

    it.each([
        ['Move web screenshot 2 earlier', ['Second', 'First']],
        ['Move web screenshot 1 later', ['Second', 'First']],
        ['Move web screenshot 1 earlier', ['First', 'Second']],
        ['Move web screenshot 2 later', ['First', 'Second']],
    ])('%s keeps focus on the button', async (name, order) => {
        const user = await openForm(buildProject({ screenshots: SHOTS }))
        const button = screen.getByRole('button', { name })

        await user.click(button)

        expect(captions()).toEqual(order)
        expect(document.activeElement).toHaveAccessibleName(/^Move web screenshot/)
    })

    it('leaves the screenshots untouched when another field is edited', async () => {
        const user = await openForm(buildProject({ screenshots: SHOTS }))
        await user.type(screen.getByLabelText('Title'), ' two')

        await user.click(save())

        expect(savedData()).not.toHaveProperty('screenshots')
    })

    it('clears the screenshots when all are removed', async () => {
        const user = await openForm(buildProject({ screenshots: [SHOTS[0]] }))
        await user.click(screen.getByRole('button', { name: 'Remove web screenshot 1' }))

        await user.click(save())

        expect(savedData().screenshots).toEqual([])
    })

    it('adds no screenshots field to a new project without pictures', async () => {
        const user = await openForm()
        await user.type(screen.getByLabelText('Title'), 'New')
        await user.type(screen.getByLabelText('Description'), 'Thing')

        await user.click(save())

        expect(mockedAddDoc.mock.calls[0][1]).not.toHaveProperty('screenshots')
    })
})
