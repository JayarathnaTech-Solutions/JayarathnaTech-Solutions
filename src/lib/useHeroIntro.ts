import { useEffect, useState } from 'react'
import type { HeroIntroPhase, IUseHeroIntroOptions } from '../types'
import { INTRO_DURATION_MS, INTRO_TRACKS, introPhaseAt, letterTrack, toWebKeyframes } from './heroTimeline'

const SETTLE_DELAY_MS = 120
const FAILSAFE_MS = 5000

// Lives as long as the page load: the intro plays on arrival, not every time
// the visitor navigates back to the home page.
export const introSession = { hasPlayed: false }

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

// A failed image counts as ready: a missing layer shouldn't hold the doors shut.
const imageReady = (url: string) =>
    new Promise<void>((resolve) => {
        const image = new Image()
        image.onload = () => resolve()
        image.onerror = () => resolve()
        image.src = url
    })

const sceneReady = (imageUrls: string[]) =>
    Promise.race([
        Promise.all(imageUrls.map(imageReady)).then(() => wait(SETTLE_DELAY_MS)),
        wait(FAILSAFE_MS),
    ])

const createAnimations = (scene: HTMLElement) => {
    const animate = (element: Element, keyframes: Keyframe[]) => {
        const animation = element.animate(keyframes, { duration: INTRO_DURATION_MS, fill: 'both' })
        animation.pause()
        return animation
    }
    const layers = Object.entries(INTRO_TRACKS).flatMap(([name, track]) =>
        Array.from(scene.querySelectorAll(`[data-track="${name}"]`), (element) =>
            animate(element, toWebKeyframes(track)),
        ),
    )
    const letters = Array.from(scene.querySelectorAll('[data-track="letter"]'), (element, index) =>
        animate(element, toWebKeyframes(letterTrack(index))),
    )
    return [...layers, ...letters]
}

/** Runs the hero's opening sequence once per page load and reports where it is. */
export const useHeroIntro = ({ sceneRef, imageUrls, isCalm }: IUseHeroIntroOptions) => {
    const [phase, setPhase] = useState<HeroIntroPhase>(() =>
        isCalm || introSession.hasPlayed ? 'done' : 'loading',
    )
    const isIntro = phase !== 'done'

    useEffect(() => {
        const scene = sceneRef.current
        if (!isIntro || !scene) return

        let isCancelled = false
        let frame = 0
        let animations: Animation[] = []

        const play = () => {
            introSession.hasPlayed = true
            animations = createAnimations(scene)
            const startedAt = performance.now()

            const tick = () => {
                const elapsedMs = Math.min(performance.now() - startedAt, INTRO_DURATION_MS)
                for (const animation of animations) animation.currentTime = elapsedMs
                setPhase(introPhaseAt(elapsedMs))
                if (elapsedMs < INTRO_DURATION_MS) frame = requestAnimationFrame(tick)
            }
            tick()
        }

        sceneReady(imageUrls).then(() => {
            if (!isCancelled) play()
        })

        return () => {
            isCancelled = true
            cancelAnimationFrame(frame)
            for (const animation of animations) animation.cancel()
        }
    }, [isIntro, imageUrls, sceneRef])

    return phase
}
