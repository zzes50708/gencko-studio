import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RingGeometry,
  Scene,
  WebGLRenderer,
  Vector3
} from 'three'
import { createCabinetModel } from './model'
import { calculateCabinet, type CabinetInput } from './config'
import type { CabinetWoodTextures } from './materials'

// 使用獨立的 XR 畫布與公尺座標，不改變原預覽器的相機或模型。
export async function placeCabinet(
  session: XRSession,
  input: CabinetInput,
  textures: CabinetWoodTextures | null
) {
  let renderer: WebGLRenderer | undefined
  let hit: XRHitTestSource | undefined
  let active = true
  let cleanup = () => {}
  session.addEventListener(
    'end',
    () => {
      active = false
      hit?.cancel()
      renderer?.setAnimationLoop(null)
      cleanup()
      renderer?.dispose()
    },
    { once: true }
  )
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType('local')
    await renderer.xr.setSession(session)
    const viewer = await session.requestReferenceSpace('viewer')
    hit = await session.requestHitTestSource?.({ space: viewer })
    if (!active || !hit) throw Error('無法取得平面')
    const scene = new Scene(),
      camera = new PerspectiveCamera()
    const model = createCabinetModel(calculateCabinet(input), textures)
    const root = model.root
    root.scale.setScalar(0.01)
    root.visible = false
    model.measurements.visible = false
    const ring = new Mesh(
      new RingGeometry(0.09, 0.1, 48),
      new MeshBasicMaterial({ color: 0xf26224 })
    )
    ring.rotation.x = -Math.PI / 2
    ring.visible = false
    scene.add(root, ring, new HemisphereLight(0xffffff, 0xdad2cb, 1.65))
    const key = new DirectionalLight(0xffffff, 2.3)
    key.position.set(2, 5, 4)
    scene.add(key)
    const eye = new Vector3()
    const place = () => {
      if (!ring.visible) return
      root.position.copy(ring.position)
      renderer!.xr.getCamera().getWorldPosition(eye)
      root.rotation.y = Math.atan2(eye.x - root.position.x, eye.z - root.position.z)
      root.visible = true
    }
    session.addEventListener('select', place)
    cleanup = () => {
      session.removeEventListener('select', place)
      model.dispose()
      ring.geometry.dispose()
      ring.material.dispose()
    }
    renderer.setAnimationLoop((_time, frame) => {
      if (!frame || !renderer || !hit) return
      const space = renderer.xr.getReferenceSpace()
      const pose = space && frame.getHitTestResults(hit)[0]?.getPose(space)
      ring.visible = !!pose && pose.transform.matrix[5] > 0.93
      if (ring.visible && pose) {
        const pos = pose.transform.position
        ring.position.set(pos.x, pos.y + 0.002, pos.z)
      }
      renderer.render(scene, camera)
    })
  } catch (error) {
    if (active) await session.end().catch(() => {})
    throw error
  }
}
