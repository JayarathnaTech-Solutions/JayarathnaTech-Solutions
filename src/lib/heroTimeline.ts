import type { HeroImageSize, HeroIntroPhase, IHeroKeyframe } from '../types'

export const INTRO_DURATION_MS = 6000

const REVEAL_START_MS = 1050
const LETTER_STAGGER_MS = 54
const LETTER_DURATION_MS = 700

const RISE = 'cubic-bezier(.2,.65,.3,1)'

// One master clock drives every layer, so each track is written in clock time
// and the layers can never drift apart.
export const INTRO_TRACKS = {
    doorLeft: [
        { atMs: 20, transform: 'translateX(0%)', easing: 'cubic-bezier(.1,.2,.8,1)' },
        { atMs: 1130, transform: 'translateX(-101%)' },
    ],
    doorRight: [
        { atMs: 20, transform: 'translateX(0%)', easing: 'cubic-bezier(.4,.6,.9,1)' },
        { atMs: 1240, transform: 'translateX(101%)' },
    ],
    kicker: [
        { atMs: 1050, opacity: 0, transform: 'translateY(0.5em)', easing: RISE },
        { atMs: 1700, opacity: 1, transform: 'translateY(0em)' },
    ],
    shade: [
        { atMs: 1500, opacity: 0, easing: 'ease-in-out' },
        { atMs: 2300, opacity: 1 },
    ],
    back: [
        { atMs: 1500, transform: 'translateY(0%)', easing: 'cubic-bezier(.45,0,.35,1)' },
        { atMs: 2900, transform: 'translateY(-1.5%)' },
    ],
    mid: [
        { atMs: 1500, transform: 'translateY(0%)', easing: 'cubic-bezier(.45,0,.3,1)' },
        { atMs: 2900, transform: 'translateY(-4%)' },
        { atMs: 3200, transform: 'translateY(-4%)', easing: 'cubic-bezier(.45,0,.55,1)' },
        { atMs: 5500, transform: 'translateY(0%)' },
    ],
    headline: [
        { atMs: 1600, transform: 'translateY(6%)', easing: 'cubic-bezier(.3,0,.4,1)' },
        { atMs: 3400, transform: 'translateY(0%)' },
    ],
    front: [
        { atMs: 1950, transform: 'translateY(66%)', easing: 'cubic-bezier(.2,.5,.2,1)' },
        { atMs: 4600, transform: 'translateY(-2.5%)', easing: 'cubic-bezier(.45,0,.55,1)' },
        { atMs: 5900, transform: 'translateY(0%)' },
    ],
} satisfies Record<string, IHeroKeyframe[]>

export const letterTrack = (index: number): IHeroKeyframe[] => {
    const startMs = REVEAL_START_MS + index * LETTER_STAGGER_MS
    return [
        { atMs: startMs, opacity: 0, transform: 'translateY(0.14em)', easing: RISE },
        { atMs: startMs + LETTER_DURATION_MS, opacity: 1, transform: 'translateY(0em)' },
    ]
}

/** Spreads a track over the full clock, holding its first and last stops at the ends. */
export const toWebKeyframes = (track: IHeroKeyframe[]): Keyframe[] => {
    const stops = track.map(({ atMs, ...style }) => ({ offset: atMs / INTRO_DURATION_MS, ...style }))
    const heldStart = { ...stops[0], offset: 0 }
    delete heldStart.easing
    return [heldStart, ...stops, { ...stops[stops.length - 1], offset: 1 }]
}

export const introPhaseAt = (elapsedMs: number): HeroIntroPhase => {
    if (elapsedMs >= INTRO_DURATION_MS) return 'done'
    if (elapsedMs >= REVEAL_START_MS) return 'revealing'
    return 'opening'
}

const STAGE_RATIO = 16 / 9
const USEFUL_PIXEL_RATIO = 1.25

/** Widths of the image files in `src/assets/hero`. */
const IMAGE_WIDTHS = { small: 1280, medium: 2000 }

/** Which size of the hero images covers a 16:9 stage that fills the viewport. */
export const sceneImageSize = (viewportWidth: number, viewportHeight: number, pixelRatio: number): HeroImageSize => {
    const stageWidth = Math.max(viewportWidth, viewportHeight * STAGE_RATIO)
    // Rounded because 900 × 16/9 is 1600.0000000000002 in floating point.
    const neededWidth = Math.round(stageWidth * Math.min(pixelRatio, USEFUL_PIXEL_RATIO))
    if (neededWidth <= IMAGE_WIDTHS.small) return 'small'
    if (neededWidth <= IMAGE_WIDTHS.medium) return 'medium'
    return 'large'
}
