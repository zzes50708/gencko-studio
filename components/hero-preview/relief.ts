import * as T from 'three'

// 用縣界的掃描線交點裁切光點，山脊只表達立體起伏，不做海拔讀值。
export function relief(shapes: T.Shape[], compact: boolean) {
  const positions: number[] = []
  const colors: number[] = []
  const step = compact ? 0.085 : 0.059
  for (const shape of shapes) {
    const paths = [shape, ...shape.holes].map((p) => p.getPoints())
    const bounds = new T.Box2().setFromPoints(paths[0]!)
    for (let y = Math.ceil(bounds.min.y / step) * step; y < bounds.max.y; y += step) {
      const hits: number[] = []
      for (const path of paths)
        for (let i = 0; i < path.length; i++) {
          const a = path[i]!,
            b = path[(i + 1) % path.length]!
          if (a.y > y !== b.y > y) hits.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y))
        }
      hits.sort((a, b) => a - b)
      for (let i = 1; i < hits.length; i += 2)
        for (let x = Math.ceil(hits[i - 1]! / step) * step; x < hits[i]!; x += step) {
          const ridge = x - 0.42 * y - 0.76 - 0.21 * Math.sin(2 * y)
          const rough =
            0.61 +
            0.22 * Math.sin(x * 14 + y * 4) +
            0.13 * Math.sin(24 * x - 11 * y) +
            0.04 * Math.cos(57 * x + 33 * y)
          const height = Math.exp(-ridge * ridge * 1.7) * rough * Math.max(0, 1 - (y * y) / 26)
          positions.push(x, y, 0.35 + height * 1.7)
          colors.push(0.38 + height, 0.092 + height * 0.54, 0.018 + height * 0.18)
        }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const sweep = { value: 0 }
  const material = new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { sweep },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float sweep; varying vec3 glow;
    void main(){
      float band=exp(-5.*abs(position.y-sweep));
      glow=color*(.13+band*1.6);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(32./gl_Position.w,1.4,3.);
    }`,
    fragmentShader: `varying vec3 glow;
    void main(){vec2 q=gl_PointCoord-.5;gl_FragColor=vec4(glow,1.-smoothstep(.03,.25,dot(q,q)));}`
  })
  // 同一掃描格的四角都落在島內才連面，岸邊與離島保持原輪廓。
  const index = new Map<number, number>(),
    triangles: number[] = []
  for (let i = 0; i < positions.length; i += 3) {
    const id = Math.round(positions[i]! / step) + 2048 * Math.round(positions[i + 1]! / step)
    index.set(id, i / 3)
  }
  for (const [id, a] of index) {
    const b = index.get(id + 1),
      c = index.get(id + 2048),
      d = index.get(id + 2049)
    if (b !== undefined && c !== undefined && d !== undefined) triangles.push(a, b, c, b, d, c)
  }
  const surface = geometry.clone()
  surface.setIndex(triangles)
  surface.computeVertexNormals()
  const reliefMat = new T.MeshStandardMaterial({
    color: '#ffddaa',
    roughness: 0.49,
    metalness: 0.21,
    flatShading: true
  })
  reliefMat.onBeforeCompile = (s) => {
    s.uniforms.sweep = sweep
    s.vertexShader =
      'varying vec3 locationTW;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n locationTW=position;'
      )
    s.fragmentShader =
      'varying vec3 locationTW;uniform float sweep;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float level=fract(locationTW.z*10.);
      float band=exp(-abs(locationTW.y-sweep)*4.);
      outgoingLight*=.16+.38*smoothstep(.35,.96,locationTW.z);
      outgoingLight+=vec3(.04,.08,.11)*smoothstep(.59,1.15,locationTW.z);
      outgoingLight+=vec3(1.,.28,.067)*(.15*(1.-smoothstep(.0,.16,level))+band*.54);
      #include <opaque_fragment>`
      )
  }
  const land = new T.Mesh(surface, reliefMat)
  land.position.z = -0.009
  const points = new T.Points(geometry, material)
  points.add(land)
  return { points, sweep }
}
