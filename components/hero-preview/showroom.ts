import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { createSurfaceTexture } from './gallery'

// 切角金屬樣本匣。
function cassette(w: number, h: number) {
  const x = w / 2,
    y = h / 2,
    d = 0.21
  const shape = new T.Shape()
  shape.moveTo(-x, -y)
  shape.lineTo(x - d, -y)
  shape.lineTo(x, -y + d)
  shape.lineTo(x, y)
  shape.lineTo(-x + d, y)
  shape.lineTo(-x, y - d)
  shape.closePath()
  return shape
}
export function specimenFrame(card: T.Group, map: T.Texture, i: number) {
  const gold = new T.MeshStandardMaterial({ color: '#f3b468', metalness: 0.86, roughness: 0.22 })
  const carbon = new T.MeshPhysicalMaterial({
    color: '#1b1010',
    metalness: 0.49,
    roughness: 0.26,
    clearcoat: 0.65
  })
  function plate(w: number, h: number, z: number, material: T.Material) {
    const obj = new T.Mesh(
      new T.ExtrudeGeometry(cassette(w, h), {
        depth: 0.076,
        bevelThickness: 0.034,
        bevelSize: 0.04,
        bevelSegments: 3,
        curveSegments: 40
      }),
      material
    )
    obj.position.z = z
    card.add(obj)
    return obj
  }
  plate(4.02, 5.7, -0.2, gold)
  plate(3.91, 5.58, -0.082, carbon)
  plate(3.48, 3.48, 0.02, gold).position.y = 0.55
  const shape = new T.ShapeGeometry(cassette(3.38, 3.38), 48)
  const pos = shape.attributes.position,
    uv = shape.attributes.uv
  for (let k = 0; k < pos.count; k++)
    uv.setXY(k, pos.getX(k) / 3.38 + 0.5, pos.getY(k) / 3.38 + 0.5)
  const print = new T.Mesh(shape, new T.MeshBasicMaterial({ map, fog: false }))
  print.position.set(0, 0.55, 0.15)

  card.add(print)
  const glass = new T.Mesh(
    shape,
    new T.MeshPhysicalMaterial({
      color: '#fff0dc',
      roughness: 0.13,
      metalness: 0.43,
      clearcoat: 1,
      transparent: true,
      opacity: 0.092,
      depthWrite: false
    })
  )
  glass.position.copy(print.position)
  glass.position.z += 0.048
  card.add(glass)
  const label = createSurfaceTexture(1024, 360, (c) => {
    c.fillStyle = '#120d0b'
    c.fillRect(0, 0, 1024, 360)
    c.fillStyle = '#ffba72'
    c.font = 'bold 39px Consolas'
    c.textAlign = 'center'
    c.fillText(
      ['01   /   H. CAUDICINCTUS', '02   /   E. MACULARIUS', '03   /   TANGERINE'][i],
      512,
      82
    )
    c.font = '600 96px "Microsoft JhengHei", sans-serif'
    c.fillStyle = '#fff3de'
    c.fillText(['肥尾守宮', '豹紋守宮', '橘系'][i], 512, 218)
    c.fillStyle = '#ff8938'
    for (let j = 0; j < 3; j++) {
      c.globalAlpha = i === j ? 1 : 0.24
      c.fillRect(348 + j * 116, 292, 96, 8)
    }
  })
  const plaque = new T.Mesh(
    new T.PlaneGeometry(3.66, 1.29),
    new T.MeshBasicMaterial({ map: label })
  )
  plaque.position.set(0, -1.97, 0.14)
  card.add(plaque)
  const id = createSurfaceTexture(1024, 96, (c) => {
    c.fillStyle = '#ffb564'
    c.font = 'bold 49px Consolas'
    c.fillText('G  /  0' + (i + 1), 16, 64)
    for (let k = 0; k < 75; k++) c.fillRect(372 + k * 8, 20, k % 3 ? 2 : 5, k % 5 ? 29 : 50)
  })
  const code = new T.Mesh(
    new T.PlaneGeometry(3.38, 0.317),
    new T.MeshBasicMaterial({ map: id, transparent: true, depthWrite: false })
  )
  code.position.set(0, 2.57, 0.14)
  card.add(code)
  const ridge = new T.InstancedMesh(new T.BoxGeometry(0.11, 0.033, 0.08), gold, 80)
  const pose = new T.Object3D()
  for (let j = 0; j < 80; j++) {
    pose.position.set(j < 40 ? -1.86 : 1.86, 2.26 - (j % 40) * 0.106, 0.084)
    pose.scale.x = j % 5 === 0 ? 1.45 : 0.62
    pose.updateMatrix()
    ridge.setMatrixAt(j, pose.matrix)
  }
  card.add(ridge)
}
export function mirror(deck: T.Group, compact: boolean) {
  const size = compact ? 224 : 384
  const glass = new Reflector(new T.CircleGeometry(3.88, 128), {
    textureWidth: size,
    textureHeight: size,
    multisample: 0,
    clipBias: 0.002
  })
  // Reflector 首次繪製會複製主相機。鏡中只繪製守宮與必要光源。
  const reflect = glass.onBeforeRender
  glass.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    const mask = camera.layers.mask
    camera.layers.set(1)
    try {
      reflect.call(glass, renderer, scene, camera, geometry, material, group)
    } finally {
      camera.layers.mask = mask
    }
  }
  const mat = glass.material as T.ShaderMaterial
  mat.fragmentShader = mat.fragmentShader.replace(
    'blendOverlay( base.rgb, color )',
    'vec3(.011,.009,.009) + min(base.rgb,vec3(2.))*vec3(.29,.246,.23)'
  )
  glass.position.z = 0.018
  deck.add(glass)
  return glass
}
