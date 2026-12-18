import { cornea } from './cornea'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeScene, disposeMaterials } from './gallery'

import packed from './packed.json'

async function openingData(signal: AbortSignal) {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const response = await fetch('/models/' + packed.file, { signal })
      if (!response.ok || !response.body) throw new Error('模型壓縮檔無法使用')
      const data = await new Response(
        response.body.pipeThrough(new DecompressionStream('gzip'))
      ).arrayBuffer()
      const vertices = new Uint16Array(data, packed.offset, packed.vertices)
      const faces = new Uint32Array(data, packed.offset + packed.vertices * 2, packed.indices)
      for (let i = 4; i < vertices.length; i++) vertices[i] = vertices[i]! + vertices[i - 4]!
      for (let i = 1; i < faces.length; i++) faces[i] = faces[i]! + faces[i - 1]!
      return data
    } catch (error) {
      if (signal.aborted) throw error
    }
  }
  const response = await fetch(GECKO_ASSET, { signal })
  if (!response.ok) throw new Error('無法載入守宮模型')
  return response.arrayBuffer()
}

const GECKO_ASSET = '/models/gecko-tripo.glb'

const SCALE = 7
export const DISPLAY_SCALE = 1.19

const LEFT_EYE = new THREE.Vector3(-0.207, 0.153, -0.264)
const RIGHT_EYE = new THREE.Vector3(-0.054, 0.155, -0.222)
const LEFT_NORMAL = new THREE.Vector3(-0.81, 0.24, -0.46).normalize()
const RIGHT_NORMAL = new THREE.Vector3(0.96, 0.23, -0.12).normalize()
const axis = [
  [-0.12, -0.34],
  [-0.15, -0.25],
  [-0.18, -0.11],
  [-0.2, 0.1],
  [-0.16, 0.26],
  [0.01, 0.34],
  [0.2, 0.29],
  [0.34, 0.12],
  [0.39, -0.03],
  [0.33, -0.17],
  [0.29, -0.31],
  [0.4, -0.44]
].map(([x, z]) => new THREE.Vector2(x!, z!))
const lengths = axis.slice(1).map((point, i) => point.distanceTo(axis[i]!))
const length = lengths.reduce((total, segment) => total + segment, 0)

function positionAlongBody(x: number, z: number) {
  let along = 0
  let nearest = Infinity
  let position = 0
  for (let i = 0; i < lengths.length; i++) {
    const segment = lengths[i]!
    const from = axis[i]!
    const to = axis[i + 1]!
    const dx = to.x - from.x
    const dz = to.y - from.y
    const t = THREE.MathUtils.clamp(
      ((x - from.x) * dx + (z - from.y) * dz) / (segment * segment),
      0,
      1
    )
    const distance = (x - from.x - t * dx) ** 2 + (z - from.y - t * dz) ** 2
    if (distance < nearest) {
      nearest = distance
      position = (along + segment * t) / length
    }
    along += segment
  }
  return position
}

function createSkin(modelTransform: THREE.Matrix4) {
  const skin = new THREE.MeshPhysicalMaterial({
    color: '#626365',
    roughness: 0.42,
    metalness: 0.09,
    clearcoat: 0.085,
    clearcoatRoughness: 0.22
  })
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.modelTransform = { value: modelTransform }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\n uniform mat4 modelTransform; varying vec3 vSkin;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vSkin = (modelTransform * vec4(position, 1.0)).xyz;'
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>

        varying vec3 vSkin;
        float scalePlate(vec2 p){
          vec2 grid=vec2(1.,1.73205);
          vec2 u=mod(p,grid)-grid*.5;
          vec2 v=mod(p+grid*.5,grid)-grid*.5;
          vec2 cell=dot(u,u)<dot(v,v)?u:v;
          vec2 id=p-cell;
          vec2 q=abs(cell+.044*sin(id.yx*53.));
          float d=max(q.x,dot(q,vec2(.5,.866)));
          return (1.-smoothstep(.33,.51,d))*(1.-.95*dot(q,q));
        }
      `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 tiles = (vSkin + vSkin.yzx * 0.27) * 165.0;
        
        vec3 coord=vSkin*199.+.23*sin(vSkin.zxy*149.);
        vec3 weights=pow(abs(normalize(cross(dFdx(vSkin),dFdy(vSkin)))),vec3(5.));
        weights/=max(.0001,weights.x+weights.y+weights.z);
        float pores=dot(weights,vec3(scalePlate(coord.yz),scalePlate(coord.xz),scalePlate(coord.xy)));
        pores=mix(pores,.54,smoothstep(.52,1.24,length(fwidth(coord))));

        // 全身共用單一橘色反照率。紋理只作用於法線，不改變色素。
        diffuseColor.rgb=vec3(.52,.086,.004);

      `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float edgeLight = pow(max(0.,1.0 - abs(dot(normal, normalize(vViewPosition)))), 3.0);
        totalEmissiveRadiance += mix(vec3(.29,.13,.072),vec3(2.65,.36,.038),smoothstep(-.62,.42,normal.x+.56*normal.y))
          * (edgeLight * .68);
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // 僅在能分辨鱗片時產生微法線。
        vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition);
        vec3 tx = cross(dy, normal), ty = cross(normal, dx);
        float det = dot(dx, tx);
        float macro = 1.0 - smoothstep(0.2, 0.85, length(fwidth(tiles)));
        vec3 relief = tx * dFdx(pores) + ty * dFdy(pores);
        normal = normalize(normal - sign(det) * relief * (0.0052 * macro / max(abs(det), 1e-8)));
        `
      )
      .replace(
        '#include <opaque_fragment>',
        `
// A non-finite specular sample would contaminate all five bloom levels.
if(any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb;
outgoingLight = clamp(outgoingLight,vec3(0.),vec3(16.));
#include <opaque_fragment>`
      )
  }
  return skin
}

export function createOpening() {
  const group = new THREE.Group()

  const animal = new THREE.Group()
  animal.scale.setScalar(SCALE)
  const modelTransform = new THREE.Matrix4()
  const leftEye = LEFT_EYE.clone().add(new THREE.Vector3(-0.001, 0.001, 0.0035))
  const gaze = new THREE.Vector3(0, 0, 0.15)
  const skin = createSkin(modelTransform)
  const sideLight = new THREE.PointLight('#ff6519', 46, 12, 1.6)
  sideLight.position.set(-3.35, 3.9, -1.7)
  const edgeLight = new THREE.DirectionalLight('#f4eee8', 2.75)
  edgeLight.position.set(3.5, 3.8, 2)
  group.add(animal, sideLight, edgeLight, edgeLight.target)

  let weights: number[] | undefined
  function animate(time: number, offset: THREE.Vector2, dt: number) {
    // Follow the softbox with a slower pupil response than the catchlight.
    const illumination = THREE.MathUtils.clamp(
      0.45 + 0.45 * offset.x - 0.32 * offset.y + 0.34 * Math.sin(time * 1.23),
      0,
      1
    )
    gaze.set(offset.x, offset.y, THREE.MathUtils.damp(gaze.z, 0.205 - 0.146 * illumination, 4, dt))
    edgeLight.intensity = 2.16 + 0.32 * offset.x + 0.24 * Math.sin(time * 0.62)
    edgeLight.position.x = 3.5 + offset.x * 1.65
    edgeLight.position.z = 2 + offset.y * 1.3
    if (!weights) return
    const cycle = time * 1.44
    weights[0] = (0.5 - 0.5 * Math.cos(cycle + 0.18 * Math.sin(cycle))) ** 1.45
    const beat = time * 1.63 + 0.17 * Math.sin(time * 0.75)
    weights[1] = Math.sin(beat)
    weights[2] = Math.cos(beat)
  }

  async function load(signal: AbortSignal) {
    const data = await openingData(signal)
    if (signal.aborted) return
    const { scene: model } = await new GLTFLoader().parseAsync(data, '/models/')
    if (signal.aborted) {
      disposeScene(model)
      return
    }
    model.updateMatrixWorld(true)
    const mesh = model.getObjectByProperty('isMesh', true)
    if (!(mesh instanceof THREE.Mesh)) {
      disposeScene(model)
      throw new Error('The preview gecko has no surface')
    }
    modelTransform.copy(mesh.matrixWorld)
    const vertex = mesh.geometry.getAttribute('position')
    // Relative morph targets also feed Three's depth pass and surface picking.
    const shapes = Array.from(
      { length: 3 },
      () => new THREE.BufferAttribute(new Float32Array(vertex.count * 3), 3)
    )
    const units = 1 / mesh.matrixWorld.getMaxScaleOnAxis()
    const point = new THREE.Vector3()
    for (let i = 0; i < vertex.count; i++) {
      point.fromBufferAttribute(vertex, i).applyMatrix4(mesh.matrixWorld)
      const s = positionAlongBody(point.x, point.z)
      const { x, y, z } = point
      const rib =
        Math.exp(-(((x + 0.178) / 0.125) ** 2 + ((z + 0.04) / 0.16) ** 2)) *
        THREE.MathUtils.smoothstep(y, -0.11, 0.05) *
        units
      shapes[0]!.setXYZ(i, (x + 0.178) * rib * 0.069, 0.009 * rib, 0)
      // 同一行進波分解成兩個正交形變，位相沿尾巴延遲，尾根平滑銜接。
      const u = THREE.MathUtils.clamp((s - 0.6) / 0.4, 0, 1)
      const amp = units * THREE.MathUtils.smoothstep(u, 0, 0.82) * (0.036 + 0.066 * u)
      const a = u * 5.5
      const dx = amp * Math.sin(a),
        dz = amp * Math.cos(a)
      shapes[1]!.setXYZ(i, dx, 0.09 * dz, 0.53 * dz)
      shapes[2]!.setXYZ(i, dz, -0.09 * dx, -0.53 * dx)
    }
    mesh.geometry.morphTargetsRelative = true
    mesh.geometry.morphAttributes.position = shapes
    mesh.updateMorphTargets()
    weights = mesh.morphTargetInfluences
    mesh.geometry.computeBoundingSphere()
    if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals()
    const previous = mesh.material
    mesh.material = skin
    disposeMaterials(new Set(Array.isArray(previous) ? previous : [previous]))

    animal.add(model, cornea(leftEye, LEFT_NORMAL, gaze), cornea(RIGHT_EYE, RIGHT_NORMAL, gaze))
  }
  return {
    group,
    animal,
    sideLight,
    display(on: boolean) {
      const factor = on ? DISPLAY_SCALE : 1
      animal.scale.setScalar(SCALE * factor)
      animal.position.y = 1.32 * (factor - 1)
    },
    animate,
    load,
    dispose: () => {
      if (!animal.children.length) skin.dispose()
    }
  }
}
