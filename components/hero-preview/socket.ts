import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// 晶片的底座、陶瓷中介板、陣列接點與散熱齒在讀取親本時依序分離。
export function socket(board: T.Group) {
  const base = new T.Group(),
    carrier = new T.Group()
  board.add(base, carrier)
  const alloy = new T.MeshStandardMaterial({ color: '#956040', metalness: 0.84, roughness: 0.3 })
  const dark = new T.MeshStandardMaterial({ color: '#251e1c', metalness: 0.79, roughness: 0.34 })
  const led = new T.MeshBasicMaterial({ color: new T.Color('#ff5209').multiplyScalar(2.8) })
  const slab = (g: T.Group, w: number, h: number, z: number, depth: number, m: T.Material) => {
    const o = new T.Mesh(new RoundedBoxGeometry(w, h, depth, 3, 0.09), m)
    o.position.z = z
    g.add(o)
  }
  slab(base, 6.51, 7.18, 0, 0.28, dark)
  slab(base, 6.36, 7.04, 0.145, 0.036, led)
  slab(base, 6.26, 6.96, 0.19, 0.09, alloy)
  slab(base, 6.14, 6.82, 0.24, 0.08, dark)
  slab(carrier, 5.96, 6.64, 0, 0.11, alloy)
  slab(carrier, 5.86, 6.54, 0.07, 0.046, led)
  slab(carrier, 5.76, 6.44, 0.13, 0.08, dark)
  const unit = new T.Object3D()
  const legs = new T.InstancedMesh(new T.CylinderGeometry(0.047, 0.061, 0.34, 8), alloy, 256)
  const tabs = new T.InstancedMesh(new T.BoxGeometry(0.075, 0.24, 0.09), alloy, 128)
  base.add(legs)
  carrier.add(tabs)
  for (let i = 0; i < 128; i++) {
    const b = Math.floor(i / 32),
      x = (i % 32) - 15.5
    const s = b < 2 ? -1 : 1
    unit.position.set(b % 2 ? x * 0.176 : s * 2.88, b % 2 ? s * 3.23 : x * 0.196, 0.42)
    unit.rotation.set(Math.PI / 2, 0, 0)
    unit.updateMatrix()
    legs.setMatrixAt(i, unit.matrix)
    unit.position.x *= 0.91
    unit.position.y *= 0.91
    unit.updateMatrix()
    legs.setMatrixAt(i + 128, unit.matrix)
    unit.rotation.set(0, 0, b % 2 ? 0 : Math.PI / 2)
    unit.position.z = 0.21
    unit.updateMatrix()
    tabs.setMatrixAt(i, unit.matrix)
  }
  return (t: number) => {
    const lift = 0.5 + 0.5 * Math.cos((t * Math.PI * 2) / 3.45)
    base.position.z = -1.63 - 0.76 * lift
    carrier.position.z = -0.91 - 0.49 * lift
  }
}
