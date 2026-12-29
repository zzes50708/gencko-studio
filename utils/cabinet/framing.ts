import { Vector3, type Box3, type PerspectiveCamera, type Group } from 'three'

// 將八個角投影到相機座標。深度也會影響透視下所需的距離。
export function frameCabinet(
  camera: PerspectiveCamera,
  position: Vector3,
  target: Vector3,
  box: Box3,
  fillX: number,
  fillY: number
) {
  const axis = position.clone().sub(target).normalize()
  const right = new Vector3().crossVectors(camera.up, axis).normalize()
  const up = new Vector3().crossVectors(axis, right)
  const tangent = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom
  const corner = new Vector3()
  let distance = 0
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        corner.set(x, y, z).sub(target)
        distance = Math.max(
          distance,
          corner.dot(axis) +
            Math.max(
              Math.abs(corner.dot(right)) / (tangent * camera.aspect * fillX),
              Math.abs(corner.dot(up)) / (tangent * fillY)
            )
        )
      }
  position.copy(target).addScaledVector(axis, Math.max(2, distance))
}

// 手機將尺寸排在畫布保留的底欄，旋轉時不會蓋住盒子或落到板材後方。
export function arrangeDimensions(
  labels: Group,
  camera: PerspectiveCamera,
  target: Vector3,
  w: number,
  h: number
) {
  if (!labels.visible || !w || !h) return
  const direction = camera.position.clone().sub(target).normalize()
  const top = Math.abs(direction.y) > 0.86
  const show = [top || Math.abs(direction.z) > 0.24, !top, top || Math.abs(direction.x) > 0.24]
  const count = show.filter(Boolean).length
  const depth = camera.position.distanceTo(target)
  const unit =
    (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) /
    (h * camera.zoom * labels.parent!.scale.x)
  const y = -1 + (2 * Math.max(19, h * 0.055)) / h
  const z = target.clone().project(camera).z
  // 寬畫布將標籤靠攏，避開右下角的櫃體及單盒尺寸卡。
  const span = Math.min(1, 510 / w)
  let n = 0
  labels.children.forEach((item, i) => {
    item.visible = !!show[i]
    const aspect = item.scale.x / item.scale.y
    const height = Math.min(32, (w / count - 6) / aspect)
    item.scale.set(height * aspect * unit, height * unit, 1)
    const x = item.visible ? ((2 * (n++ + 0.5)) / count - 1) * span : 0
    item.position.set(x, y, z).unproject(camera)
    labels.worldToLocal(item.position)
  })
}
