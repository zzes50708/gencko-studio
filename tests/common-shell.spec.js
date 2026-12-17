import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const marquee = read('../components/TheMarquee.vue')
const app = read('../app.vue')
const lightbox = read('../components/TheLightbox.vue')
const toast = read('../components/TheToast.vue')

describe('Phase 1 共用殼層 contract', () => {
  it('全站殼層不再掛載頂部公告跑馬燈', () => {
    expect(app).not.toContain('<TheMarquee')
  })

  it('全站殼層不再掛載桌機六邊形滑鼠背景', () => {
    expect(app).not.toContain('<BackgroundInteractiveGrid')
  })

  it('跑馬燈在 reduced-motion 下停止循環動畫', () => {
    expect(marquee).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.marquee-content\s*\{[\s\S]*?animation:\s*none/
    )
  })

  it('Lightbox updates compositor properties during drag and preserves safe-area padding', () => {
    expect(lightbox).toContain('canvas.value.style.transform =')
    expect(lightbox).toContain('canvas.value.style.opacity =')
    expect(lightbox).toContain('gesture.settle(0, velocity)')
    expect(lightbox).toMatch(
      /\.lightbox-overlay\s*\{[\s\S]*?padding:\s*env\(safe-area-inset-top, 0px\)\s+env\(safe-area-inset-right, 0px\)\s+env\(safe-area-inset-bottom, 0px\)\s+env\(safe-area-inset-left, 0px\)/
    )
  })

  it('Toast 使用狀態公告與只動 opacity/transform 的短 transition', () => {
    expect(toast).toContain('role="status"')
    expect(toast).toContain('aria-live="polite"')
    expect(toast).toContain(':data-visible="show"')
    expect(toast).not.toContain('<Transition')
    expect(toast).toMatch(
      /transition:\s*opacity var\(--motion-duration-fast\) var\(--motion-ease-out\),\s*transform var\(--motion-duration-fast\) var\(--motion-ease-out\)/
    )
  })
})
