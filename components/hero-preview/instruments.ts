import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// 多芯螺旋束沿晶片後側穿過，兩端朝鏡頭彎折，前後交錯可由拖曳看見。
export function genome(root: T.Group, compact: boolean) {
  const lines: T.BufferGeometry[] = []
  const time = { value: 0 }
  const pose = new T.Object3D()
  const bonds = new T.InstancedMesh(
    new T.CylinderGeometry(0.045, 0.045, 1, 10),
    new T.MeshStandardMaterial({
      color: '#ffc08a',
      roughness: 0.21,
      metalness: 0.78
    }),
    100
  )
  const beads = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshPhysicalMaterial({
      color: '#ffb764',
      roughness: 0.16,
      metalness: 0.55,
      clearcoat: 0.65
    }),
    400
  )
  const yAxis = new T.Vector3(0, 1, 0)
  function at(x: number, strand: number, lane: number) {
    const a = x * 1.46 + strand * Math.PI + lane * 0.055
    const z = -4.8 + 6.6 * T.MathUtils.smoothstep(Math.abs(x), 2, 8)
    const r = 1.42 + 0.105 * Math.cos(lane * 2.2)
    return new T.Vector3(
      x,
      0.31 * x + 1.04 * Math.sin(x * 0.79) + r * Math.cos(a),
      z + r * Math.sin(a) + 0.052 * lane
    )
  }
  for (let j = 0; j < 2; j++) {
    for (let k = -3; k <= 3; k++) {
      const curve = new T.CatmullRomCurve3(
        Array.from({ length: 121 }, (_, i) => at(i / 6 - 10, j, k))
      )
      const tube = new T.TubeGeometry(curve, compact ? 144 : 240, k === 0 ? 0.088 : 0.023, 6, false)
      const color = new T.Color(j ? '#ff5b11' : '#ffd69a').multiplyScalar(k === 0 ? 1.7 : 0.52)
      const rgb = new Float32Array(tube.attributes.position.count * 3)
      for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
      tube.setAttribute('color', new T.BufferAttribute(rgb, 3))
      lines.push(tube)
    }
  }
  for (let i = 0; i < 100; i++) {
    const x = i * 0.2 - 10,
      a = at(x, 0, 0),
      b = at(x, 1, 0)
    pose.position.lerpVectors(a, b, 0.5)
    pose.quaternion.setFromUnitVectors(yAxis, b.clone().sub(a).normalize())
    pose.scale.set(1, a.distanceTo(b), 1)
    pose.updateMatrix()
    bonds.setMatrixAt(i, pose.matrix)
    for (let k = 0; k < 4; k++) {
      pose.position.lerpVectors(a, b, [0, 0.37, 0.63, 1][k])
      pose.scale.setScalar(k === 0 || k === 3 ? 0.13 : 0.086)
      pose.updateMatrix()
      beads.setMatrixAt(i * 4 + k, pose.matrix)
      beads.setColorAt(i * 4 + k, new T.Color(k < 2 ? '#ffeedd' : '#ff6911'))
    }
  }
  const channels = new T.Mesh(
    mergeGeometries(lines),
    new T.ShaderMaterial({
      vertexColors: true,
      uniforms: { time },
      vertexShader: `varying vec3 ink; uniform float time;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      float rim=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz))),2.);
      float u=fract((abs(position.x)+time*2.8)*.237);
      ink=color*(.32+rim*1.3+exp(-u*12.)*3.8);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `varying vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}`
    })
  )
  lines.forEach((g) => g.dispose())
  root.add(beads, channels, bonds)
  return (t: number) => {
    time.value = t
    root.rotation.set(
      0.13 * Math.sin(t * 0.55),
      0.105 * Math.sin(t * 0.38),
      (compact ? 0.78 : 0.14) + 0.115 * Math.sin(0.46 * t)
    )
    root.position.y = 0.39 * Math.sin(0.67 * t)
  }
}

// 掃描儀以弧形堆疊的散熱鰭片包住地圖；脈衝沿著各個扇區依序亮起。
export function scanner(terrain: T.Group, showSonar = true) {
  const hub = new T.Group()
  terrain.add(hub)
  const unit = new T.Object3D()
  const n = 240
  const bars = new T.InstancedMesh(
    new T.BoxGeometry(0.103, 0.46, 1),
    new T.MeshStandardMaterial({ color: '#8f9aaa', roughness: 0.25, metalness: 0.84 }),
    n
  )
  const lights = new T.InstancedMesh(
    new T.BoxGeometry(0.084, 0.33, 0.025),
    new T.MeshBasicMaterial({ color: '#ffffff' }),
    n
  )
  const color = new T.Color()
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n,
      r = 6.89
    const depth = 0.55 + 0.68 * Math.pow(0.5 + 0.5 * Math.cos(a * 8), 3) + 0.26 * Math.sin(a * 32)
    unit.rotation.z = a
    unit.position.set(-r * Math.sin(a), r * Math.cos(a), -1.57 - depth * 0.5)
    unit.scale.z = depth
    unit.updateMatrix()
    bars.setMatrixAt(i, unit.matrix)
    unit.position.z = -1.54
    unit.scale.z = 1
    unit.updateMatrix()
    lights.setMatrixAt(i, unit.matrix)
    lights.setColorAt(
      i,
      color
        .set(i % 10 === 0 ? '#ffecd3' : i % 5 === 0 ? '#ff6213' : '#84421d')
        .multiplyScalar(i % 10 === 0 ? 3 : 1)
    )
  }
  hub.add(bars, lights)
  const body = new T.Mesh(
    new T.CylinderGeometry(6.75, 6.34, 1.15, 144),
    new T.MeshStandardMaterial({
      color: '#111e2a',
      metalness: 0.65,
      roughness: 0.36
    })
  )
  body.rotation.x = Math.PI / 2
  body.position.z = -2.31
  hub.add(body)
  for (const z of [-1.69, -2.24, -2.85]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(6.86, 0.045, 8, 192),
      new T.MeshBasicMaterial({ color: new T.Color('#ff5109').multiplyScalar(2.8) })
    )
    ring.position.z = z
    hub.add(ring)
  }
  // 展台鏡面完全覆蓋掃描層，只需要外圈機構。
  if (!showSonar)
    return (t: number) => {
      hub.rotation.z = t * 0.047
    }
  const sonar = new T.Mesh(
    new T.CircleGeometry(6.49, 144),
    new T.ShaderMaterial({
      uniforms: { clock: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 q;uniform float clock;
    void main(){
      float r=length(q);
      float wave=fract(r*.31-clock*.37);
      vec2 grid=abs(fract(q*1.5)-.5);
      float points=1.-smoothstep(.02,.063,length(grid));
      float line=1.-smoothstep(0.,.032,min(grid.x,grid.y));
      vec3 c=vec3(.105,.32,.48)*(.19+points+.16*line+.9*exp(-wave*23.));
      gl_FragColor=vec4(c,1.);
    }`
    })
  )
  sonar.position.z = -1.65
  terrain.add(sonar)
  return (t: number) => {
    hub.rotation.z = t * 0.047
    sonar.material.uniforms.clock.value = t
  }
}
