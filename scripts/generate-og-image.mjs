import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

// Default social-share preview (1200×630, the standard OG/Twitter card size),
// used by DEFAULT_OG_IMAGE in src/lib/siteInfo.ts. It is the home hero in one
// still frame, built from the same layers.
//
// Chrome draws it because the text needs Inter, which loads from Google Fonts
// like it does on the site. Set CHROME_PATH if Chrome is not `google-chrome`.
const WIDTH = 1200
const HEIGHT = 630

const asset = (path) => new URL(`../src/assets/${path}`, import.meta.url).href
const outputPath = fileURLToPath(new URL('../public/og-image.jpg', import.meta.url))

// WhatsApp crops the card to its middle square, so everything that matters
// stays within the central 630 px.
const html = `<!doctype html>
<meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300..800&display=block">
<style>
  * { margin: 0; box-sizing: border-box; }
  body { position: relative; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #0d0a22; color: #fff; font-family: Inter, sans-serif; text-align: center; }
  .layer { position: absolute; left: 0; top: -14px; width: ${WIDTH}px; height: 675px; object-fit: cover; }
  .shade { position: absolute; inset: 0; }
  .top { background: linear-gradient(rgb(13 8 40 / .55), transparent 45%); }
  .bottom { background: linear-gradient(transparent 62%, rgb(13 10 34 / .8) 84%, rgb(13 10 34 / .92)); }
  .logo { position: absolute; top: 36px; left: 50%; height: 56px; transform: translateX(-50%); }
  .word { position: absolute; inset-inline: 0; top: 104px; font-size: 186px; font-weight: 700; line-height: 1; letter-spacing: -.045em; }
  .kicker { position: absolute; inset-inline: 0; top: 124px; left: -38px; font-size: 25px; font-weight: 300; }
  .pitch { position: absolute; inset-inline: 0; bottom: 40px; font-size: 29px; font-weight: 500; }
</style>
<img class="layer" src="${asset('hero/back-2000.webp')}">
<div class="shade top"></div>
<div class="word">Growth</div>
<div class="kicker">Software for</div>
<img class="layer" src="${asset('hero/mid-2000.webp')}">
<img class="layer" src="${asset('hero/front-2000.webp')}">
<div class="shade bottom"></div>
<img class="logo" src="${asset('logo-dark.png')}">
<p class="pitch">Websites, web apps and business systems</p>`

const workDir = mkdtempSync(join(tmpdir(), 'og-image-'))
try {
    const pagePath = join(workDir, 'card.html')
    const shotPath = join(workDir, 'card.png')
    writeFileSync(pagePath, html)
    execFileSync(process.env.CHROME_PATH ?? 'google-chrome', [
        '--headless',
        '--hide-scrollbars',
        '--force-device-scale-factor=2',
        `--user-data-dir=${join(workDir, 'profile')}`,
        `--window-size=${WIDTH},${HEIGHT}`,
        '--virtual-time-budget=8000',
        `--screenshot=${shotPath}`,
        pagePath,
    ], { stdio: 'ignore', timeout: 45_000 })

    const { size } = await sharp(shotPath)
        .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'top' })
        .jpeg({ quality: 86, mozjpeg: true })
        .toFile(outputPath)
    console.log(`generate-og-image: wrote public/og-image.jpg (${WIDTH}x${HEIGHT}, ${Math.round(size / 1024)} KB)`)
} finally {
    rmSync(workDir, { recursive: true, force: true })
}
