import * as T from 'three'

// 兩條親代鏈由相反方向讀入。每個鹼基只更新著色器時間，不逐幀搬動實例。
export function strands(compact: boolean) {
  const root = new T.Group()
  const n = compact ? 76 : 134
  const clock = { value: 0 }
  const spine = new T.MeshStandardMaterial({ metalness: 0.71, roughness: 0.26 })
  const glass = new T.MeshStandardMaterial({ metalness: 0.38, roughness: 0.26 })
  for (const mat of [spine, glass]) {
    mat.onBeforeCompile = (s) => {
      s.uniforms.clock = clock
      s.vertexShader =
        'varying float chainX;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n chainX=(instanceMatrix*vec4(transformed,1.)).x;'
        )
      s.fragmentShader =
        'uniform float clock; varying float chainX;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
    float h=fract((abs(chainX)+clock*2.36)*.215);
    float pulse=exp(-h*9.);
    outgoingLight=(outgoingLight*(.65+pulse)+diffuseColor.rgb*(.21+pulse*3.4))*(1.-smoothstep(6.1,11.,abs(chainX)));
    #include <opaque_fragment>`
        )
    }
  }
  const balls = new T.InstancedMesh(new T.SphereGeometry(0.108, 12, 9), glass, n * 2)
  const links = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 8), spine, 4 * n - 2)
  const place = new T.Object3D(),
    axis = new T.Vector3(0, 1, 0)
  let k = 0
  const orange = new T.Color('#ff5a0c'),
    ivory = new T.Color('#ffce91'),
    silver = new T.Color('#ab9481')
  function bridge(a: T.Vector3, b: T.Vector3, r: number, color: T.Color) {
    place.position.lerpVectors(a, b, 0.5)
    place.quaternion.setFromUnitVectors(axis, b.clone().sub(a).normalize())
    place.scale.set(r, a.distanceTo(b), r)
    place.updateMatrix()
    links.setColorAt(k, color)
    links.setMatrixAt(k++, place.matrix)
  }
  const prev = [new T.Vector3(), new T.Vector3()]
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * 23
    const center = new T.Vector3(
      x,
      Math.sin(x * 0.62) * 0.84 + x * 0.11,
      -2.34 - 3.45 * (1 - T.MathUtils.smoothstep(Math.abs(x), 3.5, 6.4)) + 0.74 * Math.sin(x * 0.7)
    )
    for (let j = 0; j < 2; j++) {
      const phase = x * 1.86 + Math.PI * j
      const p = center
        .clone()
        .add(new T.Vector3(0, Math.cos(phase), Math.sin(phase)).multiplyScalar(0.83))
      const color = j ? ivory : orange
      balls.setMatrixAt(i * 2 + j, new T.Matrix4().setPosition(p))
      balls.setColorAt(i * 2 + j, color)
      if (i) bridge(prev[j]!, p, 0.062, color)
      bridge(p, center, 0.031, (i + j) % 3 ? silver : orange)
      prev[j]!.copy(p)
    }
  }
  root.add(balls, links)
  return {
    root,
    update(t: number) {
      clock.value = t
      root.rotation.set(
        0.24 * Math.sin(t * 0.56),
        0.06 * Math.cos(t * 0.44),
        (compact ? 0.94 : 0.055) + 0.077 * Math.sin(t * 0.37)
      )
      root.position.y = 0.27 * Math.sin(t * 0.84)
    }
  }
}
