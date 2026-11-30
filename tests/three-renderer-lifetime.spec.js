import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { threeRendererLifetime } from '../utils/three-renderer-lifetime.mjs'

it('repeated Timer starts retain only one listener and dispose removes it', async () => {
  const plugin = threeRendererLifetime()
  const source = readFileSync('node_modules/three/build/three.core.js', 'utf8')
  const { code } = plugin.transform(source, '/node_modules/three/build/three.core.js')
  const { Timer } = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )
  const listeners = new Set()
  const doc = {
    hidden: false,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn)
  }
  const timer = new Timer()
  for (let i = 0; i < 15; i++) timer.connect(doc)
  expect(listeners.size).toBe(1)
  timer.dispose()
  expect(listeners.size).toBe(0)
})

it('owns and disposes the renderer LUT before its properties are cleared', () => {
  const plugin = threeRendererLifetime()
  const source = readFileSync('node_modules/three/build/three.module.js', 'utf8')
  const { code } = plugin.transform(source, '/node_modules/three/build/three.module.js')
  expect(code).toContain('genckoDfgLUT ||= getDFGLUT().clone()')
  expect(code.indexOf('genckoDfgLUT.dispose()')).toBeLessThan(code.indexOf('properties.dispose()'))
  expect(code).toContain("canvas.removeEventListener( 'webglcontextlost'")
  expect(plugin.transform(source, '/other.js')).toBeNull()
  expect(() => plugin.transform('changed', '/node_modules/three/build/three.module.js')).toThrow(
    'lifecycle changed'
  )
})
