import * as T from 'three'

// 以鏡頭為基準，將遠景線稿放在主體後方，依各點景深做透視投影與視差。
export function createVista(compact: boolean) {
  const { sin, cos, PI } = Math
  const root = new T.Group()
  const motion = { value: new T.Vector4() }
  const color = { value: new T.Color() }
  const layers: T.Group[] = []
  const tau = 2 * PI
  let seed = 265
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  type Point = [number, number, number]
  for (let scene = 0; scene < 6; scene++) {
    const group = new T.Group()
    root.add(group)
    layers.push(group)
    const wires: number[] = [],
      sparks: number[] = []
    function trace(n: number, fn: (t: number) => Point, power: number, step = 0) {
      let prev = fn(0)
      for (let j = 1; j <= n; j++) {
        const end = fn(j / n)
        wires.push(...prev, power, ...end, power)
        if (step && j % step === 0) sparks.push(...end, rand() * 0.75 + 0.25)
        prev = end
      }
    }
    const rows = compact ? 22 : 45
    if (scene === 0) {
      // 峽谷兩側由遠而近的起伏等高線
      for (let i = 0; i < rows; i++) {
        const z = i / rows
        trace(
          144,
          (t) => {
            const x = t * 5 - 2.5
            const y =
              0.53 +
              0.4 * sin(x * 2 + z * 2.8) +
              0.09 * sin(6 * x + z * 4) +
              0.05 * sin(12 * x - z * 6) -
              1.55 * z
            return [x, y, z]
          },
          i % 7 === 0 ? 0.33 : 0.085,
          i % 5 === 0 ? 8 : 0
        )
      }
    }
    if (scene === 1) {
      // 分子結構與鍵結
      for (let i = 0; i < (compact ? 34 : 96); i++) {
        const x = rand() * 4.7 - 2.35,
          y = rand() * 2.7 - 1.35,
          z = rand(),
          r = 0.05 + rand() * 0.19
        trace(
          6,
          (t) => [x + cos(t * tau) * r, y + sin(t * tau) * r, z + 0.16 * sin(t * tau + 0.5)],
          0.08 + rand() * 0.22,
          3
        )
      }
    }
    if (scene === 2) {
      for (let i = -16; i <= 16; i++) {
        const a = i * 0.094
        for (const meridian of [true, false])
          trace(
            80,
            (t) => {
              const b = (t - 0.5) * PI
              const lat = meridian ? b : a,
                lon = meridian ? a : b
              return [2.25 * cos(lat) * sin(lon), 2.25 * sin(lat) - 1.5, 0.85 * cos(lat) * cos(lon)]
            },
            0.18,
            10
          )
      }
      for (let i = 0; i < 12; i++) {
        const x = rand() * 4.6 - 2.3,
          y = rand() * 1.4 - 0.75
        trace(60, (t) => [x * (1 - t), y * (1 - t) + 0.52 * sin(t * PI), t * 0.65], 0.24, 60)
      }
    }
    if (scene === 3) {
      for (let i = 0; i < rows * 4; i++) {
        const a = rand() * tau,
          r = 0.56 + rand() * 1.2
        trace(
          20,
          (t) => [
            0.42 + (r + t * 0.8) * cos(a + t * 0.15),
            0.1 + (r + t * 0.8) * sin(a + t * 0.15),
            t
          ],
          rand() * 0.34,
          20
        )
      }
    }
    if (scene === 4) {
      function branch(x: number, y: number, z: number, a: number, d: number) {
        const r = 0.13 + d * 0.066
        const end: Point = [x + r * cos(a), y + r * sin(a), z + rand() * 0.24]
        trace(
          12,
          (t) => [x + (end[0] - x) * t, y + (end[1] - y) * t * t, z + (end[2] - z) * t],
          0.12 + d * 0.045,
          12
        )
        if (d) for (const sign of [-1, 1]) branch(...end, a + sign * (0.26 + rand() * 0.49), d - 1)
      }
      for (const sign of [-1, 1]) branch(0, -0.1, 0, sign === 1 ? 0.13 : PI - 0.13, compact ? 5 : 6)
      for (let i = 0; i < 13; i++) {
        const r = 0.76 + 0.046 * i
        trace(
          152,
          (t) => [0.4 + r * cos(t * tau), 0.1 + r * sin(t * tau), 0.34],
          i % 4 === 0 ? 0.25 : 0.055
        )
      }
    }
    if (scene === 5) {
      for (let j = 0; j < rows; j++) {
        const r = 0.85 + j * 0.05
        trace(
          144,
          (t) => [r * cos(t * tau), -0.45 + r * 0.32 * sin(t * tau), 0.48 + 0.5 * sin(t * tau)],
          j % 6 === 0 ? 0.34 : 0.095,
          j % 8 === 0 ? 12 : 0
        )
      }
      for (let i = -30; i <= 30; i++) {
        const x = i * 0.085
        trace(2, (t) => [x, -0.21 + 2 * t, 0.2 + 0.17 * cos(x * 3)], i % 6 === 0 ? 0.25 : 0.07, 2)
      }
    }
    for (const dots of [false, true]) {
      const geometry = new T.BufferGeometry()
      const buffer = new T.InterleavedBuffer(new Float32Array(dots ? sparks : wires), 4)
      geometry.setAttribute('position', new T.InterleavedBufferAttribute(buffer, 3, 0))
      geometry.setAttribute('brightness', new T.InterleavedBufferAttribute(buffer, 1, 3))
      const material = new T.ShaderMaterial({
        uniforms: { motion, color },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `uniform vec4 motion; attribute float brightness; varying float power;
        void main(){
          float z=position.z;
          vec2 p=position.xy;
          p.x+=z*(motion.y*.1+.055*sin(motion.x*.18))+motion.w*(z+.2);
          p.y+=z*.055*cos(motion.x*.24+position.x);
          p/=1.28-.46*z;
          p.x/=mix(projectionMatrix[1][1]/projectionMatrix[0][0],.96,motion.z);
          p.y=mix(p.y,.47*p.y+.34,motion.z);
          power=mix(1.,.71,motion.z)*brightness*(.34+z*.66)*(.76+.24*sin(position.x*5.+motion.x*.68));
          gl_Position=vec4(p,.99994-z*.00002,1.);
          gl_PointSize=3.+brightness*9.;
        }`,
        fragmentShader: `uniform vec3 color; varying float power;void main(){
          float a=power;
          ${dots ? 'float d=length(gl_PointCoord-.5)*2.;a*=2.*exp(-13.*d*d)+.12*max(0.,1.-d);' : 'a*=.71;'}
          gl_FragColor=vec4(mix(color,vec3(.95,.13,.015),.49),a);
        }`
      })
      const obj = dots ? new T.Points(geometry, material) : new T.LineSegments(geometry, material)
      obj.frustumCulled = false
      group.add(obj)
    }
  }
  return {
    root,
    update(i: number, t: number, x: number, portrait: number, swing: number, tint: T.Color) {
      layers.forEach((layer, j) => (layer.visible = i === j))
      color.value.copy(tint)
      motion.value.set(t, x, portrait, swing * 0.18)
    }
  }
}
