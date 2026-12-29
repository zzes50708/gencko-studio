import { test, expect } from '@playwright/test'
test('模型釋放不銷毀共用貼圖，清水模和備援材質皆保留每層下半開口', async ({ page }) => {
  test.setTimeout(60000)
  await page.goto('/merch')
  await page.locator('.cabinet-workspace canvas').waitFor({ timeout: 30000 })
  await page.waitForFunction(() => {
    let c = (document.querySelector('.cabinet-workspace') as any).__vueParentComponent
    while (c && !c.setupState.woodTextures) c = c.parent
    return !!c?.setupState.woodTextures
  })
  const result = await page.locator('.cabinet-workspace').evaluate(async (el) => {
    let c = (el as any).__vueParentComponent
    while (c && !c.setupState.layout) c = c.parent
    const s = c.setupState
    const { createCabinetModel } = await import('/_nuxt/utils/cabinet/model.ts')
    const { calculateCabinet } = await import('/_nuxt/utils/cabinet/config.ts')
    const sources = s.woodTextures
    if (!sources) throw Error('正式貼圖尚未載入')
    let disposed = 0
    Object.values(sources).forEach((t: any) => t.addEventListener('dispose', () => disposed++))
    const models = []
    for (const rows of [1, 3, 4, 8]) {
      const storageHeight = rows % 2 ? 20 : 0
      const layout = calculateCabinet({
        ...s.input,
        rows,
        storageHeight,
        wheels: !!storageHeight,
        boxVariant: rows === 3 ? 'acrylic-m' : 'a4'
      })
      for (const textures of [sources, null]) {
        const model = createCabinetModel(layout, textures)
        const boards = model.root.children.filter((obj: any) => obj.name === 'cabinet-rear-board')
        const half = (layout.rowPitch - layout.configuration.boardThickness) / 2
        const slots = Array.from({ length: rows }, (_, i) => {
          const y = layout.rackBase + layout.rowPitch * i
          return boards.some((board: any) => {
            board.geometry.computeBoundingBox()
            const { min, max } = board.geometry.boundingBox
            return (
              Math.abs(board.position.y + min.y - y - half) < 0.001 &&
              Math.abs(board.position.y + max.y - y - half * 2) < 0.001
            )
          })
        })
        const offsets = new Set(
          boards.map((board: any) => board.geometry.getAttribute('uv').getX(0))
        )
        model.updateLed(true, Array(rows).fill(true), 'warm', rows)
        const closed = model.rearSpill.map((color: any) => color.r)
        model.toggleDrawer(0)
        model.animateDrawers(0.05)
        const directed = model.rearSpill[0].r > closed[0] && model.rearSpill[1].r === closed[1]
        model.updateLed(false, [], 'warm', rows)
        const noSpill = model.rearSpill.every((color: any) => color.getHex() === 0)
        models.push({
          varied: offsets.size === boards.length,
          directed,
          noSpill,
          valid: boards.length === rows + 1 + Number(!!storageHeight) && slots.every(Boolean),
          parts: model.root.children.length
        })
        model.dispose()
      }
    }
    return { disposed, models }
  })
  expect(result.disposed).toBe(0)
  expect(result.models).toHaveLength(8)
  expect(result.models.every((m: any) => m.varied && m.directed && m.noSpill)).toBe(true)
  expect(result.models.every((m: any) => m.valid && m.parts > 0)).toBe(true)
})
