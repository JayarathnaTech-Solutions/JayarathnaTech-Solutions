import { sceneImageSize } from './heroTimeline'
import doorsSmall from '../assets/hero/doors-1280.webp'
import doorsMedium from '../assets/hero/doors-2000.webp'
import doorsLarge from '../assets/hero/doors-2688.webp'
import backSmall from '../assets/hero/back-1280.webp'
import backMedium from '../assets/hero/back-2000.webp'
import backLarge from '../assets/hero/back-2688.webp'
import midSmall from '../assets/hero/mid-1280.webp'
import midMedium from '../assets/hero/mid-2000.webp'
import midLarge from '../assets/hero/mid-2688.webp'
import frontSmall from '../assets/hero/front-1280.webp'
import frontMedium from '../assets/hero/front-2000.webp'
import frontLarge from '../assets/hero/front-2688.webp'
import rainVideo from '../assets/hero/rain.mp4'

// How these files were made: src/assets/hero/README.md
export const RAIN_VIDEO_URL = rainVideo

const IMAGES = {
    small: { doors: doorsSmall, back: backSmall, mid: midSmall, front: frontSmall },
    medium: { doors: doorsMedium, back: backMedium, mid: midMedium, front: frontMedium },
    large: { doors: doorsLarge, back: backLarge, mid: midLarge, front: frontLarge },
}

/** Hero images sized for the current screen. All four share one 16:9 framing. */
export const heroImageUrls = () =>
    IMAGES[sceneImageSize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1)]

/** True when the visitor asked for less motion or less data: show stills, load no video. */
export const prefersCalmHero = () => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches || connection?.saveData === true
}
