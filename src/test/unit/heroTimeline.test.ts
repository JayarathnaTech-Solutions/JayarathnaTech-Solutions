import { describe, expect, it } from '@jest/globals'
import {
    INTRO_DURATION_MS,
    INTRO_TRACKS,
    introPhaseAt,
    letterTrack,
    sceneImageSize,
    toWebKeyframes,
} from '../../lib/heroTimeline'

describe('introPhaseAt', () => {
    it.each([
        [0, 'opening'],
        [1049, 'opening'],
        [1050, 'revealing'],
        [5999, 'revealing'],
        [INTRO_DURATION_MS, 'done'],
    ])('at %i ms the intro is %s', (elapsedMs, phase) => {
        expect(introPhaseAt(elapsedMs)).toBe(phase)
    })
})

describe('toWebKeyframes', () => {
    it.each(Object.keys(INTRO_TRACKS) as (keyof typeof INTRO_TRACKS)[])(
        'spans the whole clock for the %s track',
        (name) => {
            const keyframes = toWebKeyframes(INTRO_TRACKS[name])

            expect([keyframes.at(0)?.offset, keyframes.at(-1)?.offset]).toEqual([0, 1])
        },
    )

    it('holds the first stop until its time and the last stop to the end', () => {
        const keyframes = toWebKeyframes([
            { atMs: 3000, opacity: 0, easing: 'ease-in-out' },
            { atMs: 4500, opacity: 1 },
        ])

        expect(keyframes).toEqual([
            { offset: 0, opacity: 0 },
            { offset: 0.5, opacity: 0, easing: 'ease-in-out' },
            { offset: 0.75, opacity: 1 },
            { offset: 1, opacity: 1 },
        ])
    })
})

describe('scene tracks', () => {
    it.each(['back', 'mid', 'headline', 'front'] as const)('leaves the %s layer in its own rest position', (name) => {
        const last = INTRO_TRACKS[name].at(-1)

        expect(last?.transform).toBe(name === 'back' ? 'translateY(-1.5%)' : 'translateY(0%)')
    })

    it('overshoots the figure before it settles', () => {
        expect(INTRO_TRACKS.front.map((stop) => [stop.atMs, stop.transform])).toEqual([
            [1950, 'translateY(66%)'],
            [4600, 'translateY(-2.5%)'],
            [5900, 'translateY(0%)'],
        ])
    })

    it('reveals each letter 54 ms after the one before it', () => {
        expect([letterTrack(0)[0].atMs, letterTrack(5)[0].atMs]).toEqual([1050, 1320])
    })
})

describe('sceneImageSize', () => {
    it.each([
        ['a small phone', 360, 640, 1, 'small'],
        ['a 1x laptop', 1440, 900, 1, 'medium'],
        ['a 2x laptop', 1440, 900, 2, 'medium'],
        ['a portrait phone, sized by its height', 390, 844, 3, 'medium'],
        ['a stage exactly as wide as the medium file', 2000, 1125, 1, 'medium'],
        ['a very large screen', 3840, 2160, 2, 'large'],
    ])('picks the file for %s', (_label, width, height, pixelRatio, expected) => {
        expect(sceneImageSize(width, height, pixelRatio)).toBe(expected)
    })
})
