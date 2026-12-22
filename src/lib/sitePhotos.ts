import type { ISitePhoto } from '../types'
import codeLines from '../assets/photos/code-lines-1920.webp'
import codeLinesSmall from '../assets/photos/code-lines-960.webp'
import deskLaptop from '../assets/photos/desk-laptop-1920.webp'
import deskLaptopSmall from '../assets/photos/desk-laptop-960.webp'
import hillDawn from '../assets/photos/hill-dawn-1920.webp'
import hillDawnSmall from '../assets/photos/hill-dawn-960.webp'
import moonlitBridge from '../assets/photos/moonlit-bridge-1920.webp'
import moonlitBridgeSmall from '../assets/photos/moonlit-bridge-960.webp'
import nightRoad from '../assets/photos/night-road-1920.webp'
import nightRoadSmall from '../assets/photos/night-road-960.webp'
import palmsSunset from '../assets/photos/palms-sunset-1920.webp'
import palmsSunsetSmall from '../assets/photos/palms-sunset-960.webp'
import violetBridge from '../assets/photos/violet-bridge-1920.webp'
import violetBridgeSmall from '../assets/photos/violet-bridge-960.webp'
import violetSkyline from '../assets/photos/violet-skyline-1920.webp'
import violetSkylineSmall from '../assets/photos/violet-skyline-960.webp'

const photo = (large: string, small: string): ISitePhoto => ({
    src: large,
    srcSet: `${small} 960w, ${large} 1920w`,
})

// Sources and licences: src/assets/photos/CREDITS.md
export const sitePhotos = {
    codeLines: photo(codeLines, codeLinesSmall),
    deskLaptop: photo(deskLaptop, deskLaptopSmall),
    hillDawn: photo(hillDawn, hillDawnSmall),
    moonlitBridge: photo(moonlitBridge, moonlitBridgeSmall),
    nightRoad: photo(nightRoad, nightRoadSmall),
    palmsSunset: photo(palmsSunset, palmsSunsetSmall),
    violetBridge: photo(violetBridge, violetBridgeSmall),
    violetSkyline: photo(violetSkyline, violetSkylineSmall),
}
