import { useEffect, useRef, useState } from 'react'
import { RAIN_VIDEO_URL } from '../lib/heroMedia'
import type { IHeroRainProps } from '../types'

// The clip's colour drifts after 3.6 s, so only that much of it is used. Two
// copies take turns, and the crossfade between them hides the loop.
const LOOP_END_SECONDS = 3.6
const CROSSFADE_LEAD_SECONDS = 0.75
const PAUSE_AFTER_FADE_MS = 800
const CLIPS = [0, 1]

export const HeroRain = ({ canLoad, isPlaying }: IHeroRainProps) => {
    const videos = useRef<(HTMLVideoElement | null)[]>([])
    const [activeClip, setActiveClip] = useState(0)

    useEffect(() => {
        const active = videos.current[activeClip]
        const previous = videos.current[1 - activeClip]
        if (!isPlaying || !active) return

        active.currentTime = 0
        // Rejected when autoplay is blocked; the clip's first frame matches the still image.
        active.play().catch(() => {})
        const pauseTimer = setTimeout(() => previous?.pause(), PAUSE_AFTER_FADE_MS)

        return () => clearTimeout(pauseTimer)
    }, [isPlaying, activeClip])

    useEffect(() => {
        if (!isPlaying) videos.current.forEach((video) => video?.pause())
    }, [isPlaying])

    const handleTimeUpdate = (clip: number) => {
        const time = videos.current[clip]?.currentTime ?? 0
        if (clip === activeClip && time > LOOP_END_SECONDS - CROSSFADE_LEAD_SECONDS) setActiveClip(1 - clip)
    }

    return CLIPS.map((clip) => (
        <video
            key={clip}
            ref={(element) => {
                videos.current[clip] = element
            }}
            className="hero__media hero__rain"
            data-testid="hero-rain-video"
            data-active={isPlaying && clip === activeClip}
            src={RAIN_VIDEO_URL}
            muted
            playsInline
            preload={canLoad ? 'auto' : 'none'}
            tabIndex={-1}
            onTimeUpdate={() => handleTimeUpdate(clip)}
        />
    ))
}
