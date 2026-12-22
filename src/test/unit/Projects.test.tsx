import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getDocs } from 'firebase/firestore'
import { Projects } from '../../pages/Projects'
import { buildProject } from '../support/factories'
import { renderAtRoute } from '../support/render'

interface FakeConstraint {
    limit?: number
    startAfterId?: string
}

// query() hands its constraints straight to getDocs, so the fake below can
// page through the projects the way Firestore does.
jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    query: jest.fn((_collection: unknown, ...constraints: unknown[]) => constraints),
    limit: jest.fn((count: number) => ({ limit: count })),
    startAfter: jest.fn((doc: { id: string }) => ({ startAfterId: doc.id })),
    getDocs: jest.fn(),
}))

const mockedGetDocs = jest.mocked(getDocs)

const LOAD_MORE = { name: 'Load more projects' }

const storeProjects = (count: number) => {
    const docs = Array.from({ length: count }, (_, index) => {
        const { id, ...data } = buildProject({ id: `p${index + 1}`, title: `Project ${index + 1}` })
        return { id, data: () => data }
    })

    mockedGetDocs.mockImplementation(async (request) => {
        const constraints = request as unknown as FakeConstraint[]
        const { limit = docs.length, startAfterId }: FakeConstraint = Object.assign({}, ...constraints)
        const start = docs.findIndex((doc) => doc.id === startAfterId) + 1
        return { docs: docs.slice(start, start + limit) } as never
    })
}

const shownProjects = () => screen.queryAllByRole('heading', { name: /^Project \d+$/ }).map((title) => title.textContent)

const projectTitles = (count: number) => Array.from({ length: count }, (_, index) => `Project ${index + 1}`)

describe('Projects', () => {
    beforeEach(() => {
        mockedGetDocs.mockReset()
    })

    it.each([1, 5, 6])('does not offer more projects when all %i are already shown', async (count) => {
        storeProjects(count)

        renderAtRoute(<Projects />, '/projects')

        await waitFor(() => expect(shownProjects()).toEqual(projectTitles(count)))
        expect(screen.queryByRole('button', LOAD_MORE)).not.toBeInTheDocument()
    })

    it('shows the first six projects and offers the rest when there are seven', async () => {
        storeProjects(7)

        renderAtRoute(<Projects />, '/projects')

        expect(await screen.findByRole('button', LOAD_MORE)).toBeInTheDocument()
        expect(shownProjects()).toEqual(projectTitles(6))
    })

    it.each([7, 12])('shows all %i projects once each and stops offering more after loading the last page', async (count) => {
        storeProjects(count)
        const user = userEvent.setup()
        renderAtRoute(<Projects />, '/projects')
        const loadMore = await screen.findByRole('button', LOAD_MORE)

        await user.click(loadMore)

        await waitFor(() => expect(shownProjects()).toEqual(projectTitles(count)))
        expect(screen.queryByRole('button', LOAD_MORE)).not.toBeInTheDocument()
    })

    it('keeps offering more while a further page remains', async () => {
        storeProjects(13)
        const user = userEvent.setup()
        renderAtRoute(<Projects />, '/projects')
        const loadMore = await screen.findByRole('button', LOAD_MORE)

        await user.click(loadMore)

        await waitFor(() => expect(shownProjects()).toEqual(projectTitles(12)))
        expect(screen.getByRole('button', LOAD_MORE)).toBeEnabled()
    })

    it('offers nothing to load when there are no projects', async () => {
        storeProjects(0)

        renderAtRoute(<Projects />, '/projects')

        expect(await screen.findByText('New projects coming soon')).toBeInTheDocument()
        expect(screen.queryByRole('button', LOAD_MORE)).not.toBeInTheDocument()
    })
})
