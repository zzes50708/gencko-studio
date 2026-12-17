import * as THREE from 'three'


export const ROOM_Y = -12.2
const EGG_Y = 0.17
const TAU = Math.PI * 2
const COLUMNS = 8
const ROWS = 5
const STEPS = 10

function eggPoint(column: number, row: number) {
  const elevation = (row / ROWS) * Math.PI
  const azimuth = (column / COLUMNS) * TAU
  const seam =
    Math.sin(azimuth * 3 + row * 2.6) * 0.09 +
    Math.sin(azimuth * 7 + row) * 0.036 +
    Math.sin(column * Math.PI * 5.0 + row * 3.1) * 0.045
  const theta = elevation + Math.sin(elevation) * seam
  const bend = Math.sin(theta)
  const phi =
    azimuth +
    Math.sin(row * 2.8 + azimuth) * 0.086 +
    Math.sin(row * Math.PI * 4.5 + azimuth * 3) * 0.054
  const rib = bend * (1 - Math.cos(theta) * 0.18)
  return new THREE.Vector3(Math.cos(phi) * rib, Math.cos(theta) * 1.4, Math.sin(phi) * rib)
}

function eggPiece(column: number, row: number) {
  const corners = [eggPoint(column, row), eggPoint(column + 1, row), eggPoint(column, row + 1)]
  const center = corners
    .reduce((value, point) => value.add(point), new THREE.Vector3())
    .divideScalar(3)
  const positions: number[] = []
  const indices: number[] = []
  const edge: THREE.Vector3[] = []
  for (let y = 0; y <= STEPS; y++) {
    for (let x = 0; x <= STEPS; x++) {
      const point = eggPoint(column + x / STEPS, row + y / STEPS).sub(center)
      positions.push(point.x, point.y, point.z)
      if (x < STEPS && y < STEPS) {
        const i = y * (STEPS + 1) + x
        indices.push(i, i + 1, i + STEPS + 1, i + 1, i + STEPS + 2, i + STEPS + 1)
      }
    }
  }
  for (let step = 0; step <= STEPS; step++)
    edge.push(eggPoint(column + step / STEPS, row).multiplyScalar(1.004))
  for (let step = 1; step <= STEPS; step++)
    edge.push(eggPoint(column + 1, row + step / STEPS).multiplyScalar(1.004))
  const side = STEPS + 1
  const outerCount = side * side
  const front = positions.slice()
  for (let i = 0; i < front.length; i += 3) {
    positions.push(
      front[i]! * 0.97 - center.x * 0.03,
      front[i + 1]! * 0.97 - center.y * 0.03,
      front[i + 2]! * 0.97 - center.z * 0.03
    )
  }
  const outside = indices.slice()
  for (let i = 0; i < outside.length; i += 3)
    indices.push(
      outside[i]! + outerCount,
      outside[i + 2]! + outerCount,
      outside[i + 1]! + outerCount
    )
  for (let step = 0; step < STEPS; step++) {
    for (const [a, b] of [
      [step, step + 1],
      [step * side + STEPS, (step + 1) * side + STEPS],
      [STEPS * side + step + 1, STEPS * side + step],
      [(step + 1) * side, step * side]
    ] as const)
      indices.push(a, a + outerCount, b, b, a + outerCount, b + outerCount)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  // Keep shading continuous across fracture boundaries until pieces separate.
  const normals = new Float32Array(positions.length)
  for (let i = 0; i < outerCount; i++) {
    const x = front[i * 3]! + center.x,
      y = (front[i * 3 + 1]! + center.y) / 1.4,
      z = front[i * 3 + 2]! + center.z
    const rib = 1 - 0.18 * y
    const n = new THREE.Vector3(x, (y * rib * rib + 0.18 * (1 - y * y) * rib) / 1.4, z).normalize()
    n.toArray(normals, i * 3)
    n.negate().toArray(normals, (i + outerCount) * 3)
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return { center, geometry, trace: new THREE.BufferGeometry().setFromPoints(edge) }
}

export function createHatch() {
  const group = new THREE.Group()
  group.position.y = ROOM_Y
  const pulse = { value: 0 }

  const egg = new THREE.Group()
  egg.position.y = EGG_Y
  group.add(egg)
  const shell = new THREE.MeshPhysicalMaterial({
    color: '#f3e5ce',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
    roughness: 0.53,
    metalness: 0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.65,
    iridescence: 0.16
  })
  shell.onBeforeCompile = (shader) => {
    shader.uniforms.pulse = pulse
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 shellSurface;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nshellSurface = (modelMatrix*vec4(position,1.)).xyz;'
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float pulse;\nvarying vec3 shellSurface;'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float vein = sin(shellSurface.y*14. + 5.*sin(shellSurface.x*2.4+shellSurface.z*3.)+sin(shellSurface.z*13.));
        diffuseColor.rgb *= mix(vec3(.94,.84,.75), vec3(1.), smoothstep(-1.,-.91,vein));
        vec3 grain = shellSurface * 88.0;
        float pores = sin(grain.x + sin(grain.z)) * sin(grain.y - grain.z) * sin(grain.z + grain.y);
        float textureWeight = 1.0 - smoothstep(0.6, 2.8, length(fwidth(grain)));
        roughnessFactor = clamp(roughnessFactor + pores * textureWeight * 0.13, 0.0, 1.0);
        diffuseColor.rgb *= 1.0 + pores * textureWeight * 0.055;
      `
      )
      .replace(
        '#include <opaque_fragment>',
        `float fresnel = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight += vec3(1.7,.39,.055)*fresnel*(.72+.28*sin(pulse+shellSurface.y*3.));
 #include <opaque_fragment>`
      )
  }
  shell.forceSinglePass = true
  const fragments = Array.from({ length: COLUMNS * ROWS }, (_, index) => {
    const column = index % COLUMNS
    const row = Math.floor(index / COLUMNS)
    const { center, geometry, trace } = eggPiece(column, row)
    const mesh = new THREE.Mesh(geometry, shell)
    mesh.position.copy(center)
    const seam = new THREE.Line(
      trace,
      new THREE.LineBasicMaterial({
        color: '#b65725',
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    )
    seam.geometry.translate(-center.x, -center.y, -center.z)
    mesh.add(seam)
    seam.renderOrder = 2
    egg.add(mesh)

    const outward = center
      .clone()
      .multiply(new THREE.Vector3(1, 0.42, 1))
      .normalize()
    return { mesh, seam, center, outward, order: (row + (column % 3) * 0.7) / 5.4 }
  })

  const key = new THREE.PointLight('#fff0db', 48, 19, 1.6)
  key.position.set(-3.4, 4, 3.25)
  const fill = new THREE.PointLight('#fff8ec', 12, 16, 1.6)
  fill.position.set(3.8, 3.4, -2.8)
  const flash = new THREE.PointLight('#ff9c54', 0, 7.2, 1.7)
  flash.position.y = -0.1
  group.add(key, fill, flash)

  function update(crack: number, release: number, retreat: number) {
    shell.opacity = 1 - retreat
    flash.intensity =
      Math.sin(Math.PI * THREE.MathUtils.clamp(crack * 0.72 + release * 0.25, 0, 1)) *
      4 *
      (1 - retreat)
    fragments.forEach(({ mesh, seam, center, outward, order }, index) => {
      const trace = THREE.MathUtils.smoothstep(crack, order * 0.66, order * 0.66 + 0.23)
      const flight = THREE.MathUtils.smoothstep(release, order * 0.53, order * 0.53 + 0.46)
      const distance = (1.1 + (index % 5) * 0.72) * flight + retreat * 2.9
      const drift = Math.sin(Math.PI * flight) * 0.4
      mesh.position.copy(center).addScaledVector(outward, distance)
      mesh.position.y += drift - flight * flight * (0.65 + (index % 6) * 0.23)
      mesh.visible = retreat < 0.995
      mesh.rotation.set(
        flight * (0.4 + (index % 3) * 0.5),
        flight * (index % 2 ? 1 : -1) * 1.58,
        flight * outward.x
      )
      seam.material.color.setRGB(5 + flight, 1.1 + flight, 0.07)
      seam.material.opacity = trace * (1 - flight) * 0.86
      seam.visible = seam.material.opacity > 0.004
    })
  }

  return { group, update, pulse, egg, key, fill, shell }
}

