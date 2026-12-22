import type { RefObject } from 'react'

export type HeroIntroPhase = 'loading' | 'opening' | 'revealing' | 'done'

export type HeroImageSize = 'small' | 'medium' | 'large'

/** One stop on an intro track. `easing` shapes the move to the next stop. */
export interface IHeroKeyframe {
    atMs: number
    opacity?: number
    transform?: string
    easing?: string
}

export interface IUseHeroIntroOptions {
    sceneRef: RefObject<HTMLElement | null>
    imageUrls: string[]
    isCalm: boolean
}

export interface IHeroRainProps {
    /** Off while the intro loads, so the rain doesn't compete with the images for bandwidth. */
    canLoad: boolean
    isPlaying: boolean
}
