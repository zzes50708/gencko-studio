import {
  Color,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  ShaderChunk,
  Vector2,
  type Vector3,
  type PerspectiveCamera
} from 'three'
import { CABINET_COLUMN_CAPACITY } from './config'

// 以同一片內向曲面銜接地面和牆腳。相機拉到牆外時，近側背面不遮擋展示櫃。
export function createCabinetStudio() {
  const geometry = new LatheGeometry(
    [
      new Vector2(10, 45),
      new Vector2(10, 0.24),
      new Vector2(10, 0.12),
      new Vector2(9.96, 0.04),
      new Vector2(9.88, 0),
      new Vector2(9.76, 0),
      new Vector2(0, 0)
    ],
    96
  )
  const material = new MeshStandardMaterial({
    color: '#827f79',
    roughness: 0.83,
    envMapIntensity: 0.22
  })
  // 保留 Three 的實際受光與陰影。紋理固定於地面座標，遠處的細節隨像素覆蓋範圍淡出。
  const brightness = { value: 0 }
  const side = { value: -1 }
  const roomScale = { value: 1 }
  const footprint = new Vector2()
  const rear = { value: Array.from({ length: CABINET_COLUMN_CAPACITY }, () => new Color(0)) }
  const columns = { value: 1 }
  const spill = { value: new Color(0) }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.studioBrightness = brightness
    shader.uniforms.studioSide = side
    shader.uniforms.roomScale = roomScale
    // 近櫃腳的陰影較實，離櫃體愈遠，聚光燈的半影愈寬。
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      ShaderChunk.lights_fragment_begin.replace(
        'spotLightShadow.shadowRadius,',
        'spotLightShadow.shadowRadius * mix(.38, 1.85, smoothstep(.0, 2.5, length(max(abs(vStudio.xz * roomScale) - studioFootprint, vec2(0.))))),'
      )
    )
    shader.uniforms.studioSpill = spill
    shader.uniforms.studioRear = rear
    shader.uniforms.studioColumns = columns
    shader.uniforms.studioFootprint = { value: footprint }
    shader.vertexShader =
      'varying vec3 vStudio;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvStudio = position;'
      )
    shader.fragmentShader =
      `
      uniform float studioBrightness;
      uniform float studioSide;
      uniform float roomScale;
      uniform vec3 studioSpill;
      uniform vec3 studioRear[${CABINET_COLUMN_CAPACITY}];
      uniform float studioColumns;
      uniform vec2 studioFootprint;
      varying vec3 vStudio;
      float grain(vec2 p) {
        vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float plaster(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = smoothstep(0., 1., fract(p));
        return mix(mix(grain(cell), grain(cell + vec2(1,0)), f.x),
                   mix(grain(cell + vec2(0,1)), grain(cell + 1.), f.x), f.y) - 0.5;
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 p = vStudio.xz * roomScale;
      float r = length(vStudio.xz);
      vec2 pixel = max(fwidth(p), vec2(0.0001));
      vec2 seam = abs(fract(p / 3.2) - 0.5) * 3.2;
      vec2 joint = 1. - smoothstep(vec2(0.), pixel + .005, seam);
      float floorLight = 1. - smoothstep(1.8, 9.9, length(p - vec2(studioSide, 1.)));
      float grainFade = 1. - smoothstep(.01, .05, max(pixel.x, pixel.y));
      float stone = 1. + .095 * plaster(p * 2.) + .15 * grainFade * plaster(p * 68.);
      stone -= .19 * max(joint.x, joint.y) * min(1., .012 / max(pixel.x, pixel.y));
      vec3 floorTint = vec3(.96,.97,1.) * stone * (.30 + .5 * floorLight);
      float wall = smoothstep(9.86, 9.99, r);
      // 暖色牆面漫反射和微冷的側光分離暗色櫃體輪廓。
      vec3 wallPosition = vStudio.xyz;
      float wash = 1. - smoothstep(0., 11., length(wallPosition - vec3(studioSide * 7., 3.6, -10. + abs(studioSide)*3.)));
      float edge = 1. - smoothstep(0., 9., length(wallPosition - vec3(-studioSide * 4., 2., -9.)));
      vec3 bounce = vec3(.021,.025,.032) + vec3(.104,.072,.042) * wash + vec3(.018,.03,.045) * edge;
      bounce *= (.48 + .52 * smoothstep(0., .65, vStudio.y)) * (1. - smoothstep(5., 15., vStudio.y));
      outgoingLight = mix(outgoingLight * floorTint, outgoingLight * .14 + bounce * studioBrightness, wall);
      vec2 offset = vec2(max(0., abs(p.x) - studioFootprint.x * .78), p.y - studioFootprint.y);
      float reflection = smoothstep(-.06, .18, offset.y) * (1. - smoothstep(0., 2.3, length(offset * vec2(1.8, 1.))));
      outgoingLight += studioSpill * reflection * stone;
      float reach = -p.y - studioFootprint.y;
      if(reach > 0. && reach < 2.5 && wall < .5) {
        float u = clamp((.5 + .5*p.x/studioFootprint.x)*studioColumns-.5, 0., studioColumns-1.);
        int col = int(floor(u));
        vec3 light = mix(studioRear[col], studioRear[min(col+1,int(studioColumns)-1)],smoothstep(0.,1.,fract(u)));
        float lateral = max(0., abs(p.x) - studioFootprint.x*.77);
        float falloff = 1. - smoothstep(.0, 2.5, length(vec2(lateral * 1.85, reach)));
        outgoingLight += light * smoothstep(0., .20, reach) * falloff * falloff * stone;
      }
      #include <opaque_fragment>
    `
      )
  }
  const room = new Mesh(geometry, material)
  room.name = 'cabinet-studio'
  room.position.y = -0.012
  room.receiveShadow = true
  room.raycast = () => {}
  return {
    room,
    brightness,
    side,
    fitRoom(camera: PerspectiveCamera, target: Vector3) {
      const halfHeight = Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(target)
      // 依取景對角線保留地面邊界，旋轉或縮小時也不會露出背景底色。
      roomScale.value = Math.max(
        1,
        (halfHeight * Math.hypot(camera.aspect, 1) * 1.25 + Math.hypot(target.x, target.z) + 1.5) /
          10
      )
      room.scale.set(roomScale.value, 1, roomScale.value)
    },
    setCabinet(width: number, depth: number, bounce: Color, rearLight: Color[], count: number) {
      footprint.set(width / 2, depth / 2)
      spill.value = bounce
      rear.value = rearLight
      columns.value = count
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    }
  }
}
