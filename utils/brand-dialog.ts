import { shallowRef } from 'vue'

export function createBrandDialog() {
  const active = shallowRef<{ message: string, action: string } | null>(null)
  let resolve: ((accepted: boolean) => void) | undefined

  function ask(message: string, action = '確認') {
    if (resolve) return Promise.resolve(false)
    return new Promise<boolean>((done) => {
      resolve = done
      active.value = { message, action }
    })
  }

  function settle(accepted = false) {
    const done = resolve
    resolve = undefined
    active.value = null
    done?.(accepted)
  }
  return { active, ask, settle }
}

export const brandDialog = createBrandDialog()
export function showNotice(message: string) {
  if (typeof window !== 'undefined') void brandDialog.ask(message, '')
}
