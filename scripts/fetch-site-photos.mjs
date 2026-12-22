import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Re-creates src/assets/photos/. Every source is CC0 on Wikimedia Commons
// (free for commercial use, no attribution needed); the file pages are listed
// in src/assets/photos/CREDITS.md. Add new photos to both places.
const OUTPUT_DIR = fileURLToPath(new URL('../src/assets/photos/', import.meta.url))
const WIDTHS = [1920, 960]
const PHOTOS = {
    'palms-sunset': 'Colorful sky during sunset (Unsplash).jpg',
    'desk-laptop': 'Light Work (Unsplash).jpg',
    'code-lines': 'Colorful lines of code (Unsplash).jpg',
    'violet-bridge': 'Millennium Bridge at night (Unsplash).jpg',
    'violet-skyline': 'Bright Da Nang skyline (Unsplash).jpg',
    'hill-dawn': 'Sri Lanka (Unsplash).jpg',
    'night-road': 'Night road (Unsplash).jpg',
    'moonlit-bridge': 'Night Bridge Bright Moonlight (Unsplash).jpg',
}

const fetchPhoto = async (fileName) => {
    const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}?width=1920`
    const response = await fetch(url, {
        headers: { 'User-Agent': 'site-photo-script/1.0' },
        signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) throw new Error(`fetch-site-photos: ${fileName} responded ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
}

await mkdir(OUTPUT_DIR, { recursive: true })

// One at a time: Commons rate-limits parallel downloads.
for (const [name, fileName] of Object.entries(PHOTOS)) {
    const original = await fetchPhoto(fileName)
    for (const width of WIDTHS) {
        await sharp(original)
            .resize({ width, withoutEnlargement: true })
            .webp({ quality: 74 })
            .toFile(`${OUTPUT_DIR}${name}-${width}.webp`)
    }
    console.log(`fetch-site-photos: wrote ${name}`)
}
