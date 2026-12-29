import { createRoute } from './habitat-route'
import { leopardCoat } from './habitat-skin'
import { Bone, Group, MeshStandardMaterial, SkinnedMesh, Texture, Vector3, Quaternion } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const tau = Math.PI * 2
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
type Joint = { bone: Bone; rest: Vector3 }
function segment(base: Joint, end: Joint) {
  return end.rest.clone().sub(base.rest)
}

// 使用 hero-lab 的兩個網格版本。模型使用分米，所有關節在同一個根節點下。
export function createWalker(invalidate: () => void, mobile: boolean) {
  const root = new Group(),
    focus = new Vector3(),
    gaze = new Vector3()
  const spine: Joint[] = []
  const legs: {
    front: boolean
    side: number
    hip: Joint
    elbow: Joint
    wrist: Joint
    claws: Vector3[]
    upper: Vector3
    lower: Vector3
  }[] = []
  let route = createRoute(true, false, false)
  let disposed = false,
    loaded = false,
    time = 0,
    phase = 0,
    arch = 0,
    rest = route.state.rest,
    travel = route.state.s
  let woodHeight: ((x: number, z: number) => number) | undefined
  const path = (s: number, lateral: number, out: Vector3) =>
    route.sample(s, lateral, out, woodHeight)
  const support = (x: number, z: number, onWood: boolean) => {
    const ground = route.height(x, z)
    if (!woodHeight) return ground
    const wood = woodHeight(x, z)
    // 腳腕還在地面時，腳尖可能先踩到木根。洞頂則不能算成腳下的支撐。
    return onWood || wood - ground < 0.08 ? Math.max(ground, wood) : ground
  }
  const snout = new Vector3(),
    neck = new Vector3(),
    shoulder = new Vector3(),
    foot = new Vector3(),
    knee = new Vector3()
  const axis = new Vector3(),
    bend = new Vector3(),
    delta = new Vector3(),
    ref = new Vector3(),
    rot = new Quaternion()
  const up = new Vector3(0, 1, 0)
  function trunk(d: number, out: Vector3) {
    const tail = smooth((d - 1.1) / 0.94)
    const sway =
      0.017 * Math.sin(phase - (d - 0.55) * 4.95) + tail * 0.054 * Math.sin(phase - d * 5.8)
    path(travel - d, sway, out)
    const rise = woodHeight ? out.y - route.height(out.x, out.z) : 0
    const onWood = rise > 0.005
    const slopeLift = smooth(rise / 0.13)
    // 腹部靠近地面。身體爬上岩片時讓尾尖貼著坡面。
    out.y +=
      (-0.003 + 0.004 * Math.sin(phase * 2 - d * 2) + 0.004 * Math.sin(time * 3.4)) *
        (1 - smooth((d - 1.03) / 0.235)) +
      (0.002 + (onWood ? 0.011 : 0)) * smooth((d - 1.07) / 0.22) -
      0.008 * smooth((d - 1.28) / 0.18) * (1 - smooth((d - 1.78) / 0.15))
    // 上下坡與急轉時抬髖，給後腳留出跨過腹側的空間。
    out.y +=
      Math.max(0.053 * slopeLift, arch) * smooth((d - 0.54) / 0.4) * (1 - smooth((d - 1.31) / 0.32))
    return onWood
  }
  function align(joint: Joint, from: Vector3, to: Vector3, restVec: Vector3, heading: number) {
    // 先把肢體對準行進方向，再旋轉到解算出的肘膝方向。
    joint.bone.position.copy(from)
    rot.setFromAxisAngle(up, -heading)
    ref.copy(restVec).applyQuaternion(rot).normalize()
    delta.subVectors(to, from).normalize()
    joint.bone.quaternion.setFromUnitVectors(ref, delta).multiply(rot)
  }
  function pose() {
    if (!loaded) return
    const step = route.state.step
    const cycle = route.state.phase + 0.077
    phase = cycle * tau
    const curve = path(travel - 0.88, 0, snout) - path(travel - 1.36, 0, neck)
    arch = 0.044 * smooth((1 - Math.cos(curve)) / 0.55)
    const look = 0.022 * Math.sin(time * 2.04) + rest * 0.06 * Math.sin(time * 2.08)
    path(travel, look, snout)
    trunk(0.39, neck)
    const yaw = Math.atan2(snout.z - neck.z, snout.x - neck.x)
    gaze.set(Math.cos(yaw), 0, Math.sin(yaw))
    const pitch = Math.atan2(snout.y - neck.y + 0.024 + 0.024 * rest, 0.39)
    const head = spine[0].bone
    head.rotation.set(0, -yaw, pitch, 'YXZ')
    head.position.copy(neck).add(ref.set(0.2, 0, 0).applyQuaternion(head.quaternion))
    for (let i = 1; i < spine.length; i++) {
      const joint = spine[i],
        d = -joint.rest.x
      trunk(d, joint.bone.position)
      trunk(d - 0.04, snout)
      trunk(d + 0.04, neck)
      delta.subVectors(snout, neck)
      joint.bone.rotation.set(
        0.033 * Math.sin(phase - d * 5),
        -Math.atan2(delta.z, delta.x),
        Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) * 0.55,
        'YZX'
      )
    }
    focus.lerpVectors(head.position, spine[9].bone.position, 0.65)
    focus.y += 0.17
    const turn = path(travel - 0.48, 0, snout) - path(travel - 0.99, 0, neck)
    for (const { front, side, hip, elbow, wrist, upper, lower, claws } of legs) {
      const d = -hip.rest.x
      // 先用路徑接觸面判斷是否在木上，不能把洞內抬高的髖部當作爬上洞頂。
      const shoulderOnWood = trunk(d, shoulder)
      trunk(d - 0.04, snout)
      trunk(d + 0.04, neck)
      const heading = Math.atan2(snout.z - neck.z, snout.x - neck.x)
      rot.setFromAxisAngle(up, -heading)
      shoulder.add(ref.set(0, hip.rest.y, hip.rest.z).applyQuaternion(rot))
      if (shoulderOnWood)
        shoulder.y = Math.max(
          shoulder.y,
          support(shoulder.x, shoulder.z, true) + hip.rest.y + 0.018
        )
      // 對角腳略微錯開。支撐期的接觸點固定在地面，離地之後才向前移動。
      const u = (cycle + (front === side > 0 ? 0 : 0.5) + (front ? 0 : 0.043)) % 1
      const swing = smooth((u - 0.65) / 0.35),
        lift = Math.sin(swing * Math.PI)
      const planted = travel + hip.rest.x + (front ? 0.052 : -0.057) + (0.325 - u + swing) * step
      const angle = path(planted, 0, foot)
      // 沿沉木轉彎時內側腳掌收近軀幹，避免碰到下方的垂直木緣。
      const bendAngle = path(planted + 0.255, 0, snout) - path(planted - 0.255, 0, neck)
      const inward = smooth((side * Math.sin(bendAngle)) / 0.46)
      const climbing = woodHeight ? smooth((foot.y - route.height(foot.x, foot.z)) / 0.09) : 0
      // 小半徑彎道的內側足跡會匯聚在圓心。收短橫向距離，保留前後腳空間。
      const tight = smooth((side * Math.sin(bendAngle) - 0.35) / 0.56)
      const inset =
        0.032 * Math.abs(Math.sin(angle)) +
        (front ? 0.057 : 0.006) * inward * climbing +
        (1 - climbing) * tight * 0.058
      const lateral = side * ((front ? 0.244 : 0.223) - inset + lift * 0.026 * (1 - climbing))
      const a = path(planted, lateral, foot)
      const surface = foot.y
      const onWood = !!woodHeight && surface > route.height(foot.x, foot.z) + 0.0001
      path(planted + 0.05, lateral, snout)
      path(planted - 0.05, lateral, neck)
      const slope = Math.atan2(
        snout.y - neck.y,
        Math.max(0.064, Math.hypot(snout.x - neck.x, snout.z - neck.z))
      )
      path(planted, lateral + 0.04, snout)
      path(planted, lateral - 0.04, neck)
      const bank = Math.atan2(snout.y - neck.y, 0.08)

      wrist.bone.rotation.set(
        -bank,
        -a - side * 0.07 * lift,
        slope - 0.22 * Math.sin(tau * swing),
        'YZX'
      )
      // 用整個腳掌最低的一點做支撐，抬腳時才額外加上跨步高度。
      let contact = surface + wrist.rest.y
      if (claws.length) {
        contact = -Infinity
        for (const claw of claws) {
          ref.copy(claw).applyQuaternion(wrist.bone.quaternion)
          contact = Math.max(contact, support(foot.x + ref.x, foot.z + ref.z, onWood) - ref.y)
        }
      }
      foot.y = contact + (onWood ? 0.0025 : 0.001) + (onWood ? 0.044 : 0.035) * lift
      wrist.bone.position.copy(foot)
      // 以原網格量到的上、下肢長解兩段式反向運動學，肘朝後、膝朝前。
      axis.subVectors(foot, shoulder)
      const reach = Math.max(0.001, axis.length())
      axis.divideScalar(reach)
      const along = (upper.lengthSq() - lower.lengthSq() + reach * reach) / (2 * reach)
      const radius = Math.sqrt(Math.max(0.0002, upper.lengthSq() - along * along))
      // 身體蜷起時，彎道內側的肘膝往上收，避免前後肢擠在一起。
      const curl = smooth((side * Math.sin(turn) - 0.32) / 0.6)
      bend
        .set((front ? -0.69 : 0.61) * (1 - curl), 0.43 + curl * 0.87, side * (0.92 - 0.5 * curl))
        .applyQuaternion(rot)
      bend.addScaledVector(axis, -bend.dot(axis)).normalize()
      knee.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, radius)
      // 彎道內側局部隆起時，手肘與膝蓋也要越過樹皮。
      if (onWood) knee.y = Math.max(knee.y, support(knee.x, knee.z, true) + 0.129)
      align(hip, shoulder, knee, upper, heading)
      align(elbow, knee, foot, lower, heading)
    }
  }

  function reset(
    small: boolean,
    natural: boolean,
    soil: boolean,
    supportHeight?: (x: number, z: number) => number
  ) {
    woodHeight = supportHeight
    route = createRoute(small, natural, soil)
    travel = route.state.s
    time = phase = 0
    rest = route.state.rest
    pose()
  }
  function advance(dt: number) {
    if (!loaded) return
    time += dt
    route.advance(dt)
    travel = route.state.s
    rest = route.state.rest
    pose()
  }
  const release = (group: Group) => {
    const textures = new Set<Texture>()
    group.traverse((obj) => {
      if (!(obj instanceof SkinnedMesh)) return
      obj.skeleton.dispose()
      obj.geometry.dispose()
      for (const mat of [obj.material].flat()) {
        for (const prop of Object.values(mat)) if (prop instanceof Texture) textures.add(prop)
        mat.dispose()
      }
    })
    textures.forEach((tex) => tex.dispose())
  }
  const ready = new GLTFLoader()
    .loadAsync(mobile ? '/models/care-tripo-mobile.glb' : '/models/care-tripo.glb')
    .then(({ scene }) => {
      if (disposed) {
        release(scene)
        return
      }
      function get(name: string) {
        const bone = scene.getObjectByName(name)
        if (!(bone instanceof Bone)) throw new Error('找不到守宮骨架 ' + name)
        return { bone, rest: bone.position.clone() }
      }
      for (let i = 0; i < 29; i++) spine.push(get('Spine' + String(i).padStart(2, '0')))
      for (const front of [true, false])
        for (const side of [-1, 1]) {
          const label = (front ? 'Front' : 'Hind') + (side < 0 ? 'Left' : 'Right')
          const hip = get(label + '0'),
            elbow = get(label + '1'),
            wrist = get(label + '2')
          legs.push({
            front,
            side,
            hip,
            elbow,
            wrist,
            claws: [],
            upper: segment(hip, elbow),
            lower: segment(elbow, wrist)
          })
        }
      scene.traverse((obj) => {
        if (!(obj instanceof SkinnedMesh)) return
        obj.castShadow = obj.receiveShadow = true
        obj.frustumCulled = false
        obj.raycast = () => {}
        const mat = obj.material as MeshStandardMaterial
        obj.geometry.computeVertexNormals()
        leopardCoat(mat)
        {
          const points = obj.geometry.getAttribute('position')
          const joints = obj.geometry.getAttribute('skinIndex')
          const weights = obj.geometry.getAttribute('skinWeight')
          const feet = new Map(legs.map((leg) => [leg.wrist.bone, leg]))
          for (let i = 0; i < points.count; i++) {
            // 只保留爪底，取權重最大的關節，避免依賴骨架的排列順序。
            if (points.getY(i) > 0.024) continue
            let k = 0
            for (let j = 1; j < 4; j++)
              if (weights.getComponent(i, j) > weights.getComponent(i, k)) k = j
            const leg = feet.get(obj.skeleton.bones[joints.getComponent(i, k)])
            if (leg)
              leg.claws.push(new Vector3().fromBufferAttribute(points, i).sub(leg.wrist.rest))
          }
        }
      })
      root.add(scene)
      loaded = true
      pose()
      invalidate()
    })
  return {
    root,
    ready,
    focus,
    gaze,
    advance,
    reset,
    dispose() {
      disposed = true
      release(root)
      root.clear()
    }
  }
}
