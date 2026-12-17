import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeScene, disposeMaterials } from './gallery'

// Both input modes use this existing 2.73 MB mesh and the same material.
const EMBRYO_ASSET = '/models/gecko-embryo-mobile.glb'

export function createFinale() {
  const group = new THREE.Group()
  group.position.set(0, 0.47, 0)
  group.visible = false
  const reveal = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { reveal },
    transparent: true,
    vertexShader: `
      varying vec3 vNormal, vView, vLocal;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vLocal = position;
        vNormal = normalize(normalMatrix * normal);
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float reveal;
      varying vec3 vNormal, vView, vLocal;
      void main() {
        vec3 n = normalize(vNormal);
        float rim = pow(1.0 - max(0.0, dot(n, normalize(vView))), 2.6);
        float level = clamp((0.41 - vLocal.z + 0.17 * abs(vLocal.x)) / 0.96, 0.05, 0.96);
        float body = smoothstep(level - 0.12, level + 0.09, reveal);
        float scan = (1.0 - smoothstep(0.0, 0.17, abs(reveal - level))) * (1.0 - smoothstep(0.92, 1.0, reveal));
        float key = max(0.0, dot(n, normalize(vec3(-0.54, 0.69, 0.48))));
        float fill = max(0.0, dot(n, normalize(vec3(0.69, 0.09, 0.71))));
        vec3 shadow = vec3(0.073, 0.023, 0.010);
        vec3 amber = vec3(0.64, 0.30, 0.13);
        vec3 cream = vec3(1.0, 0.81, 0.60);
        vec3 color = mix(shadow, amber, key * 0.72 + fill * 0.15);
        color = mix(color, cream, rim * 0.50 + scan * 0.15);
        float glint = pow(max(0.0, dot(reflect(-normalize(vec3(-0.55, 0.65, 0.53)), n), normalize(vView))), 28.0);
        float transmission = pow(max(0.0, dot(-n, normalize(vec3(-0.8, 0.3, -0.4)))), 3.0);
        color += amber * transmission * (0.15 + rim * 0.39);
        float satin = pow(max(0.0, dot(reflect(-normalize(vec3(0.37, 0.86, 0.36)), n), normalize(vView))), 9.0);
        color += cream * body * (glint * 0.31 + satin * 0.13);
        float alpha = smoothstep(0.0, 0.16, reveal) * (rim * 0.30 + body * 0.72 + scan * 0.07);
        if (alpha < 0.025) discard;
        // Finish with a solid surface so overlapping folds read as anatomy, not layered glass.
        alpha = mix(min(0.94, alpha), 1.0, smoothstep(0.72, 1.0, reveal));
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `
  })
  const upright = new THREE.Group()
  upright.rotation.set(-Math.PI / 2, 0, 0)
  upright.scale.setScalar(2.77)
  group.add(upright)

  async function load(signal: AbortSignal) {
    const response = await fetch(EMBRYO_ASSET, { signal })
    if (!response.ok) throw new Error('Unable to load preview embryo')
    const { scene: model } = await new GLTFLoader().parseAsync(
      await response.arrayBuffer(),
      '/models/'
    )
    if (signal.aborted) {
      disposeScene(model)
      return
    }
    const meshes: THREE.Mesh[] = []
    model.traverse((object) => {
      if (
        object instanceof THREE.Mesh &&
        (object.geometry.getAttribute('position')?.count ?? 0) >= 3
      )
        meshes.push(object)
    })
    if (!meshes.length) {
      disposeScene(model)
      throw new Error('Preview embryo has no renderable mesh')
    }
    const box = new THREE.Box3().setFromObject(model)
    model.position.sub(box.getCenter(new THREE.Vector3()))
    const originalMaterials = new Set<THREE.Material>()
    for (const object of meshes) {
      if (!object.geometry.getAttribute('normal')) object.geometry.computeVertexNormals()
      for (const previous of Array.isArray(object.material) ? object.material : [object.material]) {
        originalMaterials.add(previous)
      }
      object.material = material
    }
    disposeMaterials(originalMaterials)
    upright.add(model)
  }

  let rotation = 0
  function update(visibility: number, delta: number) {
    reveal.value = visibility
    group.visible = visibility > 0
    if (group.visible) rotation = (rotation + Math.min(delta, 0.05) * 0.46) % (Math.PI * 2)
    group.rotation.set(
      0.13 - visibility * 0.07,
      Math.PI - 0.67 + visibility * 0.34 + rotation,
      -0.17 + visibility * 0.12
    )
    group.position.y = 0.37 + visibility * 0.2
  }

  return {
    group,
    load,
    update,
    dispose: () => {
      if (!upright.children.length) material.dispose()
    }
  }
}
