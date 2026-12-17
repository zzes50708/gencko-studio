import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createBackboneCore, createBackboneMaterial } from './backbone-material'
import { exhibits } from './exhibits'

export const BACKBONE_ASSET = '/models/scene03-main-rig.glb'
export const CARD_WIDTH = 3.5
export const CARD_HEIGHT = 2.03

export function createSurfaceTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create preview surface texture')
  paint(context)
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 4
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createWarmEnvironment() {
  const map = createSurfaceTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#210e08'
    ctx.fillRect(0, 0, 512, 256)
    const windowLight = ctx.createLinearGradient(28, 0, 405, 256)
    windowLight.addColorStop(0, '#18100e')
    windowLight.addColorStop(0.22, '#a74415')
    windowLight.addColorStop(0.48, '#ffbd78')
    windowLight.addColorStop(0.53, '#fff1db')
    windowLight.addColorStop(0.59, '#ad6839')
    windowLight.addColorStop(1, '#190f09')
    ctx.fillStyle = windowLight
    ctx.fillRect(4, 28, 503, 135)
    ctx.fillStyle = '#fff4e3'
    ctx.fillRect(275, 42, 25, 76)
    ctx.fillStyle = '#fff3df'
    ctx.fillRect(56, 55, 23, 87)
    ctx.fillStyle="#795d50"
    ctx.fillRect(330,174,144,17)
  })
  map.mapping = THREE.EquirectangularReflectionMapping
  return map
}

function createArtwork(index: number, plate?: ImageBitmap) {
  const exhibit = exhibits[index]!
  return createSurfaceTexture(768, 446, (ctx) => {
    ctx.fillStyle = '#f5eee1'
    ctx.fillRect(0, 0, 768, 446)
    if (plate)
      ctx.drawImage(
        plate,
        (index % 2) * 680,
        Math.floor(index / 2) * 340,
        680,
        340,
        10,
        10,
        748,
        297
      )
    ctx.fillStyle = '#231b16'
    ctx.font = '500 17px monospace'
    ctx.fillText(exhibit.label, 28, 340)
    ctx.font = '600 58px "Microsoft JhengHei", sans-serif'
    ctx.fillText(exhibit.title, 25, 410)
    ctx.fillStyle = '#99562d'
    ctx.font = '500 17px monospace'
    ctx.fillText('GENCKO STUDIO', 567, 402)
  })
}

export function createGallery() {
  const group = new THREE.Group()
  const backbone = new THREE.Group()
  const backboneVisibility = { value: 1 }
  const bodyMaterial = createBackboneMaterial(backboneVisibility)
  const edgeMask = createSurfaceTexture(256, 148, (ctx) => {
    const pixels = ctx.createImageData(256, 148)
    const radius = 16
    for (let y = 0; y < pixels.height; y++) {
      for (let x = 0; x < pixels.width; x++) {
        const insetX = Math.min(x, pixels.width - 1 - x)
        const insetY = Math.min(y, pixels.height - 1 - y)
        const cornerDistance = Math.hypot(
          Math.max(0, radius - insetX),
          Math.max(0, radius - insetY)
        )
        const fade = 1 - THREE.MathUtils.smoothstep(cornerDistance, radius - 2, radius)
        const offset = (y * pixels.width + x) * 4
        pixels.data[offset + 1] = Math.round(255 * fade)
        pixels.data[offset + 3] = 255
      }
    }
    ctx.putImageData(pixels, 0, 0)
  })
  edgeMask.colorSpace = THREE.NoColorSpace
  const frameMaterial = new THREE.MeshBasicMaterial({
    color: '#bf7441',
    alphaMap: edgeMask,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  })
  group.add(backbone)

  // A small, shared particle budget. Individual particles stay fixed in world space to convey depth.
  const count = 820
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const color = new THREE.Color()
  let seed = 9812
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  for (let i = 0; i < count; i++) {
    const theta = random() * Math.PI * 2
    const radius = 0.82 + random() ** 2 * 6.8
    positions.set(
      [Math.cos(theta) * radius, (random() - 0.5) * 11, Math.sin(theta) * radius],
      i * 3
    )
    color.set(i % 7 === 0 ? '#ffdea5' : '#b96436').multiplyScalar(0.37 + random() * 0.58)
    colors.set([color.r, color.g, color.b], i * 3)
  }
  const dustGeometry = new THREE.BufferGeometry()
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  dustGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const dustMap = createSurfaceTexture(48, 48, (ctx) => {
    const fade = ctx.createRadialGradient(24, 24, 1, 24, 24, 24)
    fade.addColorStop(0, '#fff5dd')
    fade.addColorStop(0.3, '#fff5ddbb')
    fade.addColorStop(1, '#fff5dd00')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 48, 48)
  })
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({
      size: 0.074,
      map: dustMap,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.78
    })
  )
  group.add(dust)

  function curvedPanel(width: number, height: number, depth: number) {
    const geometry = new THREE.PlaneGeometry(width, height, 24, 1)
    const positions = geometry.getAttribute('position')
    const radius = 3.4
    for (let i = 0; i < positions.count; i++) {
      const angle = positions.getX(i) / radius
      positions.setXYZ(
        i,
        Math.sin(angle) * radius,
        positions.getY(i),
        (Math.cos(angle) - 1) * radius + depth
      )
    }
    geometry.computeVertexNormals()
    return geometry
  }
  const housing = curvedPanel(CARD_WIDTH, CARD_HEIGHT, 0.08)
  const art = curvedPanel(CARD_WIDTH - 0.045, CARD_HEIGHT - 0.045, 0.095)
  const cards = exhibits.map((_, index) => {
    const card = new THREE.Group()
    const artwork = createArtwork(index)
    const surface = new THREE.MeshPhysicalMaterial({
      map: artwork,
      alphaMap: edgeMask,
      side: THREE.DoubleSide,
      transparent: true,
      alphaTest: 0.01,
      opacity: 0.9,
      roughness: 0.48,
      metalness: 0.08,
      clearcoat: 0.33,
      clearcoatRoughness: 0.17,
      envMapIntensity: 0.73,
      emissive: '#fff0db',
      emissiveMap: artwork,
      emissiveIntensity: 0.27
    })
    surface.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float scan = 0.5 + 0.5 * cos(vMapUv.y * 378.0);
        scan *= 1.0 - smoothstep(0.45, 2.5, fwidth(vMapUv.y) * 378.0);
        float rim = 1.0 - smoothstep(0.0, 0.065, min(min(vMapUv.x, 1.0 - vMapUv.x), min(vMapUv.y, 1.0 - vMapUv.y)));
        totalEmissiveRadiance += vec3(0.42, 0.135, 0.038) * (scan * 0.018 + rim * 0.62);
        `
      )
    }
    card.add(new THREE.Mesh(housing, frameMaterial), new THREE.Mesh(art, surface))
    group.add(card)
    return { card, surface }
  })
  const lamp = new THREE.SpotLight('#ffd6ac', 23, 32, 0.62, 0.72, 1.45)
  lamp.position.set(-3.7, 6.1, 7.2)
  const softbox = new THREE.DirectionalLight('#ffdfbd', 1.65)
  softbox.position.set(-3.1, 3.7, 7.6)
  const rim = new THREE.PointLight('#ff8c42', 19, 14, 1.65)
  rim.position.set(0.5, 0.8, -2.35)
  group.add(lamp, softbox, rim)

  async function loadPhotography(signal: AbortSignal) {
    const plateResponse = await fetch('/previews/gencko-exhibit-plates.webp', { signal })
    if (plateResponse.ok) {
      const plate = await createImageBitmap(await plateResponse.blob())
      try {
        if (signal.aborted) return
        cards.forEach(({ surface }, index) => {
          surface.map?.dispose()
          surface.map = surface.emissiveMap = createArtwork(index, plate)
        })
      } finally {
        plate.close()
      }
    }
  }

  async function load(signal: AbortSignal) {
    // Printed labels remain usable if the optional photographic plate cannot be decoded.
    void loadPhotography(signal).catch(() => {})
    const response = await fetch(BACKBONE_ASSET, { signal })
    if (!response.ok) throw new Error('Unable to load preview backbone')
    const data = await response.arrayBuffer()
    const { scene: model } = await new GLTFLoader().parseAsync(data, '/models/')
    if (signal.aborted) {
      disposeScene(model)
      return
    }
    const bounds = new THREE.Box3().setFromObject(model)
    const extent = bounds.getSize(new THREE.Vector3())
    const modelScale = (23.2 * 0.96) / Math.max(extent.x, extent.y, extent.z)
    if (!Number.isFinite(modelScale)) {
      disposeScene(model)
      throw new Error('Preview backbone has no renderable bounds')
    }
    model.scale.setScalar(modelScale)
    model.position.sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(modelScale))

    const oriented = new THREE.Group()
    oriented.quaternion.setFromUnitVectors(
      new THREE.Vector3(0.0002, -0.19, 0.9818).normalize(),
      new THREE.Vector3(0, 1, 0)
    )
    oriented.add(model)
    oriented.add(createBackboneCore(oriented))
    // Keep the original vertical crop with the preview camera's wider card orbit.
    oriented.scale.setScalar(
      (11.9 * Math.tan(THREE.MathUtils.degToRad(21))) /
        (5.9 * Math.tan(THREE.MathUtils.degToRad(27.5)))
    )
    const oldMaterials = new Set<THREE.Material>()
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      if (!object.geometry.getAttribute('normal')) object.geometry.computeVertexNormals()
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        oldMaterials.add(material)
      }
      object.material = bodyMaterial
    })
    disposeMaterials(oldMaterials)
    backbone.add(oriented)
  }

  return { group, backbone, backboneVisibility, cards, dust, load, bodyMaterial }
}

export function disposeMaterials(materials: Set<THREE.Material>) {
  const textures = new Set<THREE.Texture>()
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) texture.dispose()
}

export function disposeScene(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse((object) => {
    if (
      !(
        object instanceof THREE.Mesh ||
        object instanceof THREE.Points ||
        object instanceof THREE.Line
      )
    )
      return
    if (object instanceof THREE.InstancedMesh) object.dispose()
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material])
      materials.add(material)
  })
  for (const geometry of geometries) geometry.dispose()
  disposeMaterials(materials)
}
