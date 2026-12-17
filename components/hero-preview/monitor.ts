import * as T from 'three'

// 監測帶沿地圖後方展開，掃描點與餘暉取自同一條曲線。
export function monitor(compact: boolean) {
  const root = new T.Group()
  const phase = { value: 0 }
  const samples: T.Vector3[] = []
  const bell = (x: number, w: number) => Math.exp((-x * x) / (w * w))
  for (let i = 0; i <= 860; i++) {
    const x = (i / 860) * 24 - 12,
      u = ((x + 14.6) % 5.2) - 2.6
    const y =
      0.28 * bell(u + 0.89, 0.22) -
      0.38 * bell(u + 0.21, 0.091) +
      1.57 * bell(u, 0.105) -
      0.75 * bell(u - 0.24, 0.137) +
      0.49 * bell(u - 1.01, 0.35)
    samples.push(new T.Vector3(x, y, 0.55 * Math.cos(x * 0.68)))
  }
  const trace = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(samples), 900, 0.026, 6, false),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { phase },
      vertexShader: `varying float x;void main(){x=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float x;uniform float phase;
  void main(){float t=fract(phase-x/12.);float h=exp(-t*9.);
    gl_FragColor=vec4(vec3(1.,.19,.028)*(.48+h*5.)+vec3(3.,1.4,.8)*exp(-t*124.),smoothstep(2.7,4.6,abs(x))*(1.-smoothstep(6.,11.,abs(x))));}`
    })
  )
  root.add(trace)
  const lines = []
  for (let i = -46; i <= 46; i++) {
    const x = i * 0.25
    lines.push(x, -2, -0.62, x, 2, -0.62)
  }
  for (let i = -8; i <= 8; i++) lines.push(-11.5, i * 0.25, -0.62, 11.5, i * 0.25, -0.62)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(lines, 3))
  root.add(
    new T.LineSegments(
      g,
      new T.LineBasicMaterial({
        color: '#ff7534',
        transparent: true,
        opacity: 0.064,
        depthWrite: false
      })
    )
  )
  root.position.set(0, 0.28, -2.9)
  root.rotation.z = 0.067
  if (compact) root.scale.set(0.56, 0.68, 1)
  return {
    root,
    update(t: number) {
      phase.value = t * 0.39
    }
  }
}
