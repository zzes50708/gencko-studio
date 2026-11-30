import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { tresProductionDevtools } from '../utils/tres-production-devtools.mjs'
import { Mesh, SphereGeometry } from 'three'

describe('production Tres scene lifetime', () => {
  it('keeps the pointer fallback cache weak without changing per-scene identity', () => {
    const path = 'node_modules/@pmndrs/pointer-events/dist/intersections/intersector.js'
    const source = readFileSync(path, 'utf8')
    const { code } = tresProductionDevtools().transform(source, '/' + path)
    expect(code).toContain('sceneVoidObjectMap = new WeakMap()')
    const getVoidObject = new Function(
      'Mesh',
      'SphereGeometry',
      code.replace(/^import[^\n]+\n/, '').replace('export function', 'function') +
        ';return getVoidObject;'
    )(Mesh, SphereGeometry)
    const scene = {},
      other = {}
    expect(getVoidObject(scene)).toBe(getVoidObject(scene))
    expect(getVoidObject(scene)).not.toBe(getVoidObject(other))
    expect(getVoidObject(scene).parent).toBe(scene)
    expect(getVoidObject(scene).isVoidObject).toBe(true)
  })
  it('omits the installed library inspector registration while retaining scene rendering', () => {
    const source = readFileSync('node_modules/@tresjs/core/dist/tres.js', 'utf8')
    const plugin = tresProductionDevtools()
    expect(plugin.apply).toBe('build')
    const { code } = plugin.transform(source, '/node_modules/@tresjs/core/dist/tres.js')
    expect(code).not.toContain('registerTresDevtools(ctx?.app, context$1)')
    expect(code).toContain('mountCustomRenderer')
    expect(code).toContain('provide(INJECTION_KEY, context$1)')
    expect(code).toContain('tryOnScopeDispose(stop)')
    expect(
      plugin.transform(source, 'C:\\app\\node_modules\\@tresjs\\core\\dist\\tres.js?x')
    ).toBeTruthy()
  })
  it('leaves other modules alone and requires review after upstream changes', () => {
    const plugin = tresProductionDevtools()
    expect(plugin.transform('unchanged', '/other/tres.js')).toBeNull()
    expect(() => plugin.transform('changed', '/node_modules/@tresjs/core/dist/tres.js')).toThrow(
      'registration changed'
    )
  })
})
