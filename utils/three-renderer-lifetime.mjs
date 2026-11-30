/**
 * Three r184's shared DFG LUT retains a dispose listener for each WebGLRenderer.
 * Own a texture wrapper per renderer, sharing the immutable LUT pixel source.
 * Dispose it before the renderer's WebGL properties are cleared.
 * @returns {import('vite').Plugin}
 */
export function threeRendererLifetime() {
  return {
    name: 'gencko-three-renderer-lifetime',
    apply: 'build',
    enforce: 'pre',
    transform(source, id) {
      const path = id.replaceAll('\\', '/').split('?')[0]
      if (path.endsWith('/three/build/three.core.js')) {
        const connect = 'connect( document ) {'
        if (source.split(connect).length !== 2)
          throw new Error('Three Timer lifecycle changed; review the reconnect compatibility fix')
        // Tres can resume an already active loop. Timer.connect otherwise replaces
        // its handler reference without removing the previous document listener.
        return { code: source.replace(connect, `${connect}\n\t\tthis.disconnect();`), map: null }
      }
      if (!path.endsWith('/three/build/three.module.js')) return null
      const dispose = 'this.dispose = function () {\n\n\t\t\tcanvas.removeEventListener'
      const uniform = 'm_uniforms.dfgLUT.value = getDFGLUT();'
      if (source.split(dispose).length !== 2 || source.split(uniform).length !== 2)
        throw new Error('Three DFG LUT lifecycle changed; review the renderer compatibility fix')
      return {
        code: source
          .replace(
            dispose,
            `let genckoDfgLUT;
          this.dispose = function () {
            if (genckoDfgLUT) {
              genckoDfgLUT.dispose();
              genckoDfgLUT = undefined;
            }
            canvas.removeEventListener`
          )
          .replace(uniform, 'm_uniforms.dfgLUT.value = (genckoDfgLUT ||= getDFGLUT().clone());'),
        map: null
      }
    }
  }
}
