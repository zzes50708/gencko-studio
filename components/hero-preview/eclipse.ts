import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createSurfaceTexture } from './gallery'

// 樣本板與展台共用同一套校準刻度，所有線路合併為一張透明印刷層。
export function sampleBed() {
  const root = new T.Group()
  root.rotation.x = -Math.PI / 2
  root.position.y = -1.26
  const steel = new T.MeshStandardMaterial({ color: '#54606d', metalness: 0.82, roughness: 0.29 })
  const dark = new T.MeshStandardMaterial({ color: '#122132', metalness: 0.37, roughness: 0.49 })
  const copper = new T.MeshStandardMaterial({ color: '#ea8a42', metalness: 0.66, roughness: 0.28 })
  for (const [size, z, mat] of [
    [7.76, -0.43, steel],
    [7.64, -0.29, copper],
    [7.58, -0.17, dark]
  ] as const) {
    const plate = new T.Mesh(new RoundedBoxGeometry(size, size, 0.17, 3, 0.08), mat)
    plate.position.z = z
    root.add(plate)
  }
  const map = createSurfaceTexture(1536, 1536, (c) => {
    c.clearRect(0, 0, 1536, 1536)
    for (let i = 0; i <= 40; i++) {
      const p = 68 + 35 * i
      c.fillStyle = i % 5 ? '#93beed29' : '#93beed55'
      c.fillRect(68, p, 1400, 1.6)
      c.fillRect(p, 68, 1.6, 1400)
    }
    c.translate(768, 768)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      c.fillStyle = '#ffd89d'
      for (let k = -95; k <= 95; k++) c.fillRect(k * 7.2, -726, 2, k % 10 ? 10 : 29)
      c.fillRect(-735, -735, 74, 6)
      c.fillRect(-735, -735, 6, 74)
    }
    for (let j = 0; j < 180; j++) {
      c.rotate(Math.PI / 90)
      c.fillStyle = j % 5 ? '#ffbf7f99' : '#fff1ca'
      c.fillRect(-1.5, 588, 3, j % 5 ? 10 : 33)
    }
    c.lineWidth = 3
    for (const r of [573, 637, 647]) {
      c.strokeStyle = r === 637 ? '#ff712c' : '#ffd6a588'
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.stroke()
    }
  })
  const silk = new T.Mesh(
    new T.PlaneGeometry(7.55, 7.55),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  )
  silk.position.z = -0.077
  root.add(silk)
  const pins = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.46, 0.18), copper, 112)
  const pose = new T.Object3D()
  for (let i = 0; i < 112; i++) {
    const a = (Math.floor(i / 28) * Math.PI) / 2
    pose.rotation.z = a
    pose.position
      .set(((i % 28) - 13.5) * 0.24, 3.91, -0.35)
      .applyAxisAngle(new T.Vector3(0, 0, 1), a)
    pose.updateMatrix()
    pins.setMatrixAt(i, pose.matrix)
  }
  root.add(pins)
  // 同一張局部陰影貼圖供樣本板與旋轉展台使用，與模型同步縮放。
  const shadow = createSurfaceTexture(192, 192, () => {})
  const contact = new T.Mesh(
    new T.PlaneGeometry(7.5, 7.5),
    new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })
  )
  contact.position.z = -0.054
  contact.renderOrder = 2
  root.add(contact)
  function ground(animal: T.Group) {
    animal.updateWorldMatrix(true, true)
    const ctx = (shadow.image as HTMLCanvasElement).getContext('2d')!
    const point = new T.Vector3()
    ctx.fillStyle = '#00000044'
    animal.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const vertices = node.geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i += 3) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld)
        if (point.y < 0.1)
          ctx.fillRect((0.5 + point.x / 7.5) * 192, (0.5 + point.z / 7.5) * 192, 3, 3)
      }
    })
    ctx.filter = 'blur(4px)'
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(ctx.canvas, 0, 0)
    shadow.needsUpdate = true
  }
  // 銅接點延伸至四邊訊號線，以單次繪製傳遞掃描脈衝。
  const traces: number[] = [],
    progress: number[] = []
  for (let edge = 0; edge < 4; edge++) {
    const angle = (edge * Math.PI) / 2,
      c = Math.cos(angle),
      s = Math.sin(angle)
    for (let lane = 0; lane < 28; lane++) {
      const x = (lane - 13.5) * 0.24,
        side = Math.sign(x)
      const turn = 4.36 + Math.abs(x) * 0.51
      const path: [number, number][] = [
        [x, 4.1],
        [x, turn],
        [x + side * 1.36, turn + 1.36],
        [x + side * 1.36, 10.5]
      ]
      for (const j of [0, 1, 1, 2, 2, 3]) {
        const [u, v] = path[j]!
        traces.push(u * c - v * s, u * s + v * c, -0.38)
        progress.push(v, lane + edge * 28)
      }
    }
  }
  const wires = new T.BufferGeometry()
  wires.setAttribute('position', new T.Float32BufferAttribute(traces, 3))
  wires.setAttribute('signal', new T.Float32BufferAttribute(progress, 2))
  const clock = { value: 0 }
  root.add(
    new T.LineSegments(
      wires,
      new T.ShaderMaterial({
        uniforms: { clock },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader:
          'attribute vec2 signal;varying vec2 route;void main(){route=signal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float clock;varying vec2 route;
      void main(){
        float pulse=fract(.14*route.x-.28*clock+fract(route.y*.618));
        float glow=exp(-pulse*36.)*step(.61,fract(route.y*.39));
        gl_FragColor=vec4(mix(vec3(.57,.15,.035),vec3(2.,.77,.22),glow),(.22+glow)*(1.-smoothstep(5.,10.5,route.x)));
      }`
      })
    )
  )
  const beam = new T.Mesh(
    new T.PlaneGeometry(7, 0.39),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying float y;void main(){gl_FragColor=vec4(1.,.32,.046,exp(-abs(y-.5)*9.)*.84);}'
    })
  )
  beam.position.z = -0.065
  root.add(beam)
  return {
    root,
    shadow,
    ground,
    update(t: number) {
      clock.value = t
      beam.position.y = 3.35 * Math.sin(t * 0.66)
    }
  }
}
