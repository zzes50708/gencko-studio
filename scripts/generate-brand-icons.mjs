import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

// Deterministic web assets from the existing brand artwork; no remote image dependency.
await mkdir('public/pwa', { recursive: true })
await sharp('public/logo.png').resize(72, 72).webp({ quality: 85 }).toFile('public/pwa/nav-logo.webp')
for (const size of [192, 512]) {
  await sharp('public/logo.png').resize(size, size).png().toFile(`public/pwa/icon-${size}.png`)
}
await sharp('public/logo.png').resize(180, 180).png().toFile('public/pwa/apple-touch-icon.png')
await sharp('public/logo.png').resize(410, 410).extend({ top: 51, bottom: 51, left: 51, right: 51, background: '#e6e3e3' }).png().toFile('public/pwa/maskable-512.png')
console.log('已由既有 Logo 產生導覽縮圖及 PWA 圖示。')
