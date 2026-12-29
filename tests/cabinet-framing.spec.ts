import { describe, it, expect } from 'vitest'
import { Box3, Group, PerspectiveCamera, Sprite, Vector3 } from 'three'
import { arrangeDimensions, frameCabinet } from '../utils/cabinet/framing'

describe('爬櫃自動取景', () => {
  it.each([
    [320, 625],
    [390, 310],
    [318, 180],
    [1080, 1080]
  ])('%i × %i 下，窄高櫃和拆解範圍都完整入鏡', (w, h) => {
    const camera = new PerspectiveCamera(38, w / h, 0.1, 100)
    for (const box of [
      new Box3(new Vector3(-1, 0, -1), new Vector3(1, 4.8, 1)),
      new Box3(new Vector3(-3.5, 0, -2.4), new Vector3(3.5, 6, 5))
    ]) {
      const center = box.getCenter(new Vector3())
      for (const dir of [
        [0, 0.1, 1],
        [1, 0, 0],
        [0, 1, 0.01],
        [1, 0.6, 1],
        [0, 0.1, -1]
      ]) {
        camera.position.copy(center).add(new Vector3(...dir))
        frameCabinet(camera, camera.position, center, box, 0.9, 0.78)
        camera.lookAt(center)
        camera.updateMatrixWorld()
        let fill = 0
        for (const x of [box.min.x, box.max.x])
          for (const y of [box.min.y, box.max.y])
            for (const z of [box.min.z, box.max.z]) {
              const point = new Vector3(x, y, z).project(camera)
              expect(Math.abs(point.x)).toBeLessThanOrEqual(0.901)
              expect(Math.abs(point.y)).toBeLessThanOrEqual(0.781)
              fill = Math.max(fill, Math.abs(point.x), Math.abs(point.y))
            }
        expect(fill).toBeGreaterThan(0.77)
      }
    }
  })
  it('正面、側面、俯視和斜視只展示可讀的軸向', () => {
    const labels = new Group(),
      camera = new PerspectiveCamera(38, 390 / 310, 0.1, 100)
    new Group().add(labels)
    for (const axis of ['寬', '高', '深']) {
      const sprite = new Sprite()
      sprite.name = axis
      labels.add(sprite)
    }
    for (const [x, y, z, want] of [
      [0, 0, 10, '寬高'],
      [10, 0, 0, '高深'],
      [0, 10, 0.1, '寬深'],
      [6, 4, 7, '寬高深']
    ] as const) {
      camera.position.set(x, y, z)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      arrangeDimensions(labels, camera, new Vector3(), 390, 310)
      expect(
        labels.children
          .filter((o) => o.visible)
          .map((o) => o.name)
          .join('')
      ).toBe(want)
    }
  })
})
