import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, screen } from '@testing-library/react'
import { CinematicHero } from '../../components/CinematicHero'
import { introSession } from '../../lib/useHeroIntro'
import { mockReducedMotion, mockWebAnimations } from '../support/browserFakes'
import { renderAtRoute } from '../support/render'

const FAILSAFE_MS = 5000
const INTRO_MS = 6000

const advance = async (ms: number) => {
    await act(async () => {
        await jest.advanceTimersByTimeAsync(ms)
    })
}

describe('CinematicHero', () => {
    let removeWebAnimations: () => void

    beforeEach(() => {
        jest.useFakeTimers()
        introSession.hasPlayed = false
        mockReducedMotion(false)
        removeWebAnimations = mockWebAnimations()
    })

    afterEach(() => {
        removeWebAnimations()
        jest.useRealTimers()
        mockReducedMotion(false)
    })

    it('names the headline as one phrase for assistive technology', () => {
        renderAtRoute(<CinematicHero />)

        expect(screen.getByRole('heading', { level: 1, name: 'Software for Growth' })).toBeInTheDocument()
    })

    it('says what the company builds', () => {
        renderAtRoute(<CinematicHero />)

        expect(screen.getByText('We design and build websites, web apps and business systems')).toBeInTheDocument()
    })

    it('links to the project portfolio', () => {
        renderAtRoute(<CinematicHero />)

        expect(screen.getByRole('link', { name: 'See our work' })).toHaveAttribute('href', '/projects')
    })

    it('starts the rain as soon as the doors open', async () => {
        renderAtRoute(<CinematicHero />)

        await advance(FAILSAFE_MS + 100)

        expect(screen.getAllByTestId('hero-rain-video')[0]).toHaveAttribute('data-active', 'true')
    })

    it('loads no media from another site', () => {
        const { container } = renderAtRoute(<CinematicHero />)

        const sources = Array.from(container.querySelectorAll('img, video'), (media) => media.getAttribute('src'))

        expect(sources.filter((source) => source?.startsWith('http'))).toEqual([])
    })

    it('keeps the doors closed while the scene loads', async () => {
        renderAtRoute(<CinematicHero />)

        await advance(FAILSAFE_MS - 100)

        expect(screen.getByTestId('hero')).toHaveAttribute('data-phase', 'loading')
    })

    it('opens the doors at the failsafe when the media never loads', async () => {
        renderAtRoute(<CinematicHero />)

        await advance(FAILSAFE_MS + 100)

        expect(screen.getByTestId('hero')).toHaveAttribute('data-phase', 'opening')
    })

    it('leaves the rain clips unloaded while the scene is loading', () => {
        renderAtRoute(<CinematicHero />)

        const clips = screen.getAllByTestId('hero-rain-video')

        expect(clips.map((clip) => clip.getAttribute('preload'))).toEqual(['none', 'none'])
    })

    it('opens the doors as soon as every image is ready', async () => {
        const restoreImage = globalThis.Image
        globalThis.Image = class {
            onload: (() => void) | null = null
            set src(_url: string) {
                setTimeout(() => this.onload?.(), 0)
            }
        } as unknown as typeof Image
        renderAtRoute(<CinematicHero />)

        await advance(300)

        expect(screen.getByTestId('hero')).toHaveAttribute('data-phase', 'opening')
        globalThis.Image = restoreImage
    })

    it('removes the doors once the intro ends', async () => {
        renderAtRoute(<CinematicHero />)

        await advance(FAILSAFE_MS + INTRO_MS + 100)

        expect(screen.queryByTestId('hero-doors')).not.toBeInTheDocument()
    })

    it('goes straight to the final frame on a second visit in the same page load', () => {
        introSession.hasPlayed = true

        renderAtRoute(<CinematicHero />)

        expect(screen.queryByTestId('hero-doors')).not.toBeInTheDocument()
        expect(screen.getByTestId('hero')).toHaveAttribute('data-phase', 'done')
    })

    it('shows a still final frame with no video when the visitor prefers reduced motion', () => {
        mockReducedMotion(true)

        const { container } = renderAtRoute(<CinematicHero />)

        expect(screen.getByTestId('hero')).toHaveAttribute('data-phase', 'done')
        expect(container.querySelector('video')).toBeNull()
    })

    it('crossfades to the second rain clip before the first one drifts', () => {
        introSession.hasPlayed = true
        renderAtRoute(<CinematicHero />)
        const [first, second] = screen.getAllByTestId('hero-rain-video') as HTMLVideoElement[]
        Object.defineProperty(first, 'currentTime', { value: 2.9, writable: true })

        fireEvent.timeUpdate(first)

        expect(first).toHaveAttribute('data-active', 'false')
        expect(second).toHaveAttribute('data-active', 'true')
    })

    it('keeps the first rain clip on until the crossfade point', () => {
        introSession.hasPlayed = true
        renderAtRoute(<CinematicHero />)
        const [first] = screen.getAllByTestId('hero-rain-video') as HTMLVideoElement[]
        Object.defineProperty(first, 'currentTime', { value: 2.8, writable: true })

        fireEvent.timeUpdate(first)

        expect(first).toHaveAttribute('data-active', 'true')
    })
})
