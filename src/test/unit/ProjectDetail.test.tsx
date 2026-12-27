import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { getDoc } from 'firebase/firestore'
import { ProjectDetail } from '../../pages/ProjectDetail'
import type { IProjectScreenshot } from '../../types'
import { buildProject, buildScreenshot } from '../support/factories'
import { renderWithHistory } from '../support/render'

jest.mock('firebase/firestore', () => ({
    ...jest.requireActual<typeof import('firebase/firestore')>('firebase/firestore'),
    getDoc: jest.fn(),
}))

const mockedGetDoc = jest.mocked(getDoc)

const SHOTS = [
    buildScreenshot({ url: 'https://example.com/m1.png', view: 'mobile', caption: 'Phone home' }),
    buildScreenshot({ url: 'https://example.com/w1.png', caption: 'Web home' }),
    buildScreenshot({ url: 'https://example.com/w2.png', caption: 'Vehicles' }),
]

const renderProject = async (screenshots?: IProjectScreenshot[]) => {
    const { id, ...data } = buildProject({ screenshots })
    mockedGetDoc.mockResolvedValue({ id, data: () => data, exists: () => true } as never)
    renderWithHistory(<ProjectDetail />, `/projects/${id}`, '/projects/:projectId')
    await screen.findByRole('heading', { level: 1, name: data.title })
}

const openButton = (caption: string) => screen.getByRole('button', { name: `View larger: ${caption}` })

const viewer = () => screen.getByRole('dialog', { name: 'Screenshots' })

const openViewer = async (caption: string) => {
    const user = userEvent.setup()
    await renderProject(SHOTS)
    await user.click(openButton(caption))
    return user
}

describe('ProjectDetail screenshots', () => {
    beforeEach(() => {
        mockedGetDoc.mockReset()
    })

    it.each([undefined, []])('has no screenshots section for %p', async (screenshots) => {
        await renderProject(screenshots)

        expect(screen.queryByRole('heading', { name: 'Screenshots' })).not.toBeInTheDocument()
    })

    it('shows the web group before the mobile group', async () => {
        await renderProject(SHOTS)

        const groups = screen.getAllByRole('heading', { level: 3, name: /^(Web|Mobile)$/ })

        expect(groups.map((group) => group.textContent)).toEqual(['Web', 'Mobile'])
    })

    it.each([
        ['web', 'Mobile'],
        ['mobile', 'Web'],
    ] as const)('shows only the %s group when there are no other pictures', async (view, missing) => {
        await renderProject([buildScreenshot({ view })])

        expect(screen.queryByRole('heading', { level: 3, name: missing })).not.toBeInTheDocument()
    })

    it('loads the small pictures lazily', async () => {
        await renderProject(SHOTS)

        expect(screen.getByRole('img', { name: 'Web home' })).toHaveAttribute('loading', 'lazy')
    })

    it('opens the clicked picture with its caption and place', async () => {
        await openViewer('Vehicles')

        expect(within(viewer()).getByRole('img', { name: 'Vehicles' })).toBeInTheDocument()
        expect(within(viewer()).getByText('2 of 3')).toBeInTheDocument()
        expect(within(viewer()).getByRole('button', { name: 'Close' })).toHaveFocus()
    })

    it('offers visitors no download', async () => {
        await openViewer('Web home')

        expect(within(viewer()).queryByRole('link')).not.toBeInTheDocument()
    })

    it.each([
        ['{ArrowRight}', '3 of 3'],
        ['{ArrowLeft}', '1 of 3'],
    ])('moves with %s', async (key, place) => {
        const user = await openViewer('Vehicles')

        await user.keyboard(key)

        expect(within(viewer()).getByText(place)).toBeInTheDocument()
    })

    it.each([
        ['Next picture', 'Phone home', '1 of 3'],
        ['Previous picture', 'Web home', '3 of 3'],
    ])('wraps around with %s', async (button, from, place) => {
        const user = await openViewer(from)

        await user.click(within(viewer()).getByRole('button', { name: button }))

        expect(within(viewer()).getByText(place)).toBeInTheDocument()
    })

    it('has nothing to step through with one picture', async () => {
        const user = userEvent.setup()
        await renderProject([buildScreenshot()])

        await user.click(openButton('Home page'))

        expect(within(viewer()).queryByRole('button', { name: /picture/ })).not.toBeInTheDocument()
    })

    it.each(['{Escape}', '{Enter}'])('closes with %s and returns to the picture', async (key) => {
        const user = await openViewer('Vehicles')

        await user.keyboard(key)

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(openButton('Vehicles')).toHaveFocus()
    })

    it('keeps focus inside while tabbing', async () => {
        const user = await openViewer('Web home')

        await user.tab({ shift: true })

        expect(viewer()).toContainElement(document.activeElement as HTMLElement)
    })

    it('says so when the large picture cannot be loaded', async () => {
        await openViewer('Web home')

        fireEvent.error(within(viewer()).getByRole('img', { name: 'Web home' }))

        expect(within(viewer()).getByRole('alert')).toHaveTextContent('could not be loaded')
    })
})

const browserBack = () => screen.getByRole('button', { name: 'Browser back' })

const projectTitle = () => screen.queryByRole('heading', { level: 1, name: buildProject().title })

describe('ProjectDetail screenshots and the Back button', () => {
    beforeEach(() => {
        mockedGetDoc.mockReset()
    })

    it('closes the large view and stays on the page', async () => {
        const user = await openViewer('Web home')

        await user.click(browserBack())

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(projectTitle()).toBeInTheDocument()
        expect(openButton('Web home')).toHaveFocus()
    })

    it.each([
        ['Escape', async (user: UserEvent) => user.keyboard('{Escape}')],
        ['Close', async (user: UserEvent) => user.click(within(viewer()).getByRole('button', { name: 'Close' }))],
        ['the background', async (user: UserEvent) => user.click(within(viewer()).getByTestId('viewer-backdrop'))],
    ])('leaves no history entry after closing with %s', async (_way, close) => {
        const user = await openViewer('Web home')
        await close(user)

        await user.click(browserBack())

        expect(screen.getByText('Previous page')).toBeInTheDocument()
    })

    it('stays open when the opening click was a double click', async () => {
        await openViewer('Web home')

        // The second click of a double click lands on the view that has just opened.
        fireEvent.click(within(viewer()).getByTestId('viewer-backdrop'), { detail: 2 })

        expect(viewer()).toBeInTheDocument()
    })

    it('closes at once after being opened with a double click', async () => {
        const user = await openViewer('Web home')
        await user.keyboard('{Escape}')
        const thumbnail = screen.getByRole('button', { name: 'View larger: Web home' })
        // Both clicks arrive before the large view is on screen.
        act(() => {
            thumbnail.click()
            thumbnail.click()
        })

        await user.keyboard('{Escape}')

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('adds no history entry when stepping through pictures', async () => {
        const user = await openViewer('Web home')
        await user.keyboard('{ArrowRight}{ArrowRight}')
        await user.click(within(viewer()).getByRole('button', { name: 'Previous picture' }))

        await user.click(browserBack())

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(projectTitle()).toBeInTheDocument()
    })

    it('stays on the page when Escape repeats before the view has closed', async () => {
        await openViewer('Web home')

        act(() => {
            fireEvent.keyDown(window, { key: 'Escape' })
            fireEvent.keyDown(window, { key: 'Escape' })
        })

        expect(projectTitle()).toBeInTheDocument()
    })
})

const finger = (clientX: number, clientY: number) => ({ clientX, clientY })

const swipe = (from: [number, number], to: [number, number]) => {
    fireEvent.touchStart(viewer(), { touches: [finger(...from)] })
    fireEvent.touchEnd(viewer(), { touches: [], changedTouches: [finger(...to)] })
}

const place = () => within(viewer()).getByText(/ of 3$/).textContent

describe('ProjectDetail screenshots on touch screens', () => {
    beforeEach(() => {
        mockedGetDoc.mockReset()
        Object.defineProperty(window, 'visualViewport', { configurable: true, value: { scale: 1 } })
    })

    it.each([
        ['left', [300, 200], [180, 215], '3 of 3'],
        ['right', [100, 200], [220, 190], '1 of 3'],
    ] as const)('moves when swiped %s', async (_way, from, to, expected) => {
        await openViewer('Vehicles')

        swipe([...from], [...to])

        expect(place()).toBe(expected)
    })

    it.each([
        ['a short drag', [200, 200], [170, 200]],
        ['a vertical drag', [200, 400], [190, 150]],
        ['a diagonal drag', [200, 200], [130, 130]],
    ] as const)('stays on %s', async (_way, from, to) => {
        await openViewer('Vehicles')

        swipe([...from], [...to])

        expect(place()).toBe('2 of 3')
    })

    // Chrome otherwise takes a swipe to the right as "go back".
    it('keeps the browser from going back on a sideways swipe only while open', async () => {
        const user = await openViewer('Vehicles')
        const whileOpen = document.documentElement.style.overscrollBehaviorX

        await user.keyboard('{Escape}')

        expect(whileOpen).toBe('contain')
        expect(document.documentElement.style.overscrollBehaviorX).not.toBe('contain')
    })

    it('stays while two fingers pinch', async () => {
        await openViewer('Vehicles')

        fireEvent.touchStart(viewer(), { touches: [finger(300, 200)] })
        fireEvent.touchStart(viewer(), { touches: [finger(300, 200), finger(100, 200)] })
        fireEvent.touchEnd(viewer(), { touches: [finger(100, 200)], changedTouches: [finger(150, 200)] })
        fireEvent.touchEnd(viewer(), { touches: [], changedTouches: [finger(100, 200)] })

        expect(place()).toBe('2 of 3')
    })

    it('stays while a zoomed picture is being dragged around', async () => {
        await openViewer('Vehicles')
        Object.defineProperty(window, 'visualViewport', { configurable: true, value: { scale: 2.5 } })

        swipe([300, 200], [100, 200])

        expect(place()).toBe('2 of 3')
    })
})
