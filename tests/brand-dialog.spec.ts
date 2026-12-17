import { describe, expect, it, vi } from 'vitest'
import { createBrandDialog } from '../utils/brand-dialog'

describe('品牌對話框', () => {
  it('取消後回傳 false，不執行受保護的操作', async () => {
    const dialog = createBrandDialog()
    const submit = vi.fn()
    const run = async () => {
      if (await dialog.ask('繼續？')) submit()
    }
    const pending = run()
    expect(submit).not.toHaveBeenCalled()
    dialog.settle(false)
    dialog.settle(true)
    await pending
    expect(submit).not.toHaveBeenCalled()
    expect(dialog.active.value).toBeNull()
  })
  it('重入不取代原始內容，雙擊確認只送一次', async () => {
    const dialog = createBrandDialog()
    const submit = vi.fn()
    const run = async (message: string) => {
      if (await dialog.ask(message)) submit(message)
    }
    const first = run('第一筆')
    await run('第二筆')
    expect(dialog.active.value?.message).toBe('第一筆')
    dialog.settle(true)
    dialog.settle(true)
    await first
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit).toHaveBeenCalledWith('第一筆')
  })
  it('關閉後可再次開啟，預設關閉視為取消', async () => {
    const dialog = createBrandDialog()
    const pending = dialog.ask('舊操作')
    dialog.settle()
    expect(await pending).toBe(false)
    const next = dialog.ask('新操作')
    dialog.settle(true)
    expect(await next).toBe(true)
  })
})
