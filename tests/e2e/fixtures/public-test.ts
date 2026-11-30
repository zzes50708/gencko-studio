import { test as base, type Browser } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { installPublicSnapshot } from '../../../scripts/public-snapshot-routes.mjs'

export * from '@playwright/test'

const snapshot: Record<string, any[]> | null = process.env.GENCKO_PUBLIC_SNAPSHOT
  ? JSON.parse(readFileSync(process.env.GENCKO_PUBLIC_SNAPSHOT, 'utf8')).tables
  : null

export const test = base.extend<{}, { browser: Browser }>({
  context: async ({ context }, use) => {
    await installPublicSnapshot(context, snapshot)
    await use(context)
  },
  browser: [
    async ({ browser }, use) => {
      const wrapped = new Proxy(browser, {
        get(target, property) {
          if (property === 'newContext')
            return async (...args: Parameters<Browser['newContext']>) => {
              const context = await target.newContext(...args)
              await installPublicSnapshot(context, snapshot)
              return context
            }
          const value = Reflect.get(target, property)
          return typeof value === 'function' ? value.bind(target) : value
        }
      })
      await use(wrapped)
    },
    { scope: 'worker' }
  ]
})
