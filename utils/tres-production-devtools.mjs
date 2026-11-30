/** Tres 5.8 registers a devtools plugin for every canvas, even in production.
 * The pending inspector registrations retain unmounted scene contexts.
 * Keep development inspection, but omit that registration in production builds.
 * @returns {import('vite').Plugin}
 */
export function tresProductionDevtools() {
  return {
    name: 'gencko-tres-production-devtools',
    apply: 'build',
    enforce: 'pre',
    transform(source, id) {
      const path = id.replaceAll('\\', '/').split('?')[0]
      if (path.endsWith('/@pmndrs/pointer-events/dist/intersections/intersector.js')) {
        const cache = 'const sceneVoidObjectMap = new Map();'
        if (source.split(cache).length !== 2)
          throw new Error('Pointer scene cache changed; review the weak cache compatibility fix')
        // Values reference their scene through .parent; a normal Map keeps every old canvas alive.
        return {
          code: source.replace(cache, 'const sceneVoidObjectMap = new WeakMap();'),
          map: null
        }
      }
      if (!path.endsWith('/@tresjs/core/dist/tres.js')) return null
      const registration =
        'if (typeof window !== "undefined" && ctx?.app) registerTresDevtools(ctx?.app, context$1);'
      const stop = 'const stop = () => {\n\t\ttimer.stop();\n\t\tpause();\n\t};'
      if (source.split(registration).length !== 2)
        throw new Error('Tres devtools registration changed; review the production lifecycle guard')
      if (source.split(stop).length !== 2)
        throw new Error('Tres render loop changed; review the timer disposal guard')
      return {
        code: source.replace(registration, '').replace(stop, `${stop}\n\ttryOnScopeDispose(stop);`),
        map: null
      }
    }
  }
}
