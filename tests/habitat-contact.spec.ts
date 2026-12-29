import { readFileSync } from 'node:fs'
import { MeshStandardMaterial, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { afterEach, expect, it, vi } from 'vitest'
import { createWalker } from '../utils/habitat-gecko'
import { buildLandscape } from '../utils/habitat-landscape'
import { earth } from '../utils/habitat-route'

afterEach(() => vi.restoreAllMocks())

// 實際載入帶骨架的網格，量蒙皮後的腳趾到木面及底材的距離。
// 一個場景單位為 10 公分，容許 1.5 毫米的三角面取樣誤差。
for (const mobile of [true, false]) {
  it(`${mobile ? '手機' : '桌機'}版守宮上下沉木、進出躲避屋時，至少兩腳著地`, async () => {
    const small = mobile
    const mat = new MeshStandardMaterial()
    const landscape = buildLandscape(small, true, { stone: mat, wood: mat, earth: mat })
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
      const bytes = readFileSync(new URL('../public' + url, import.meta.url))
      return new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
    })
    const walker = createWalker(() => {}, mobile)
    try {
      await walker.ready
      vi.spyOn(Math, 'random').mockReturnValue(0.48)
      walker.reset(small, true, true, landscape.support)
      const mesh = walker.root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
      const { position, skinIndex } = mesh.geometry.attributes
      const soles = new Map<number, number[]>()
      for (let i = 0; i < position.count; i++) {
        const bone = skinIndex.getX(i)
        if (
          position.getY(i) > 0.012 ||
          !/(Front|Hind)(Left|Right)2$/.test(mesh.skeleton.bones[bone].name)
        )
          continue
        if (!soles.has(bone)) soles.set(bone, [])
        soles.get(bone)!.push(i)
      }
      expect(soles.size).toBe(4)
      // 轉身和從洞口起步時，腳掌和頭部不能在相鄰影格間突然跳位。
      const wrists = [...soles.keys()].map((i) => mesh.skeleton.bones[i].position)
      const previous = wrists.map((point) => point.clone())
      const head = mesh.skeleton.getBoneByName('Spine00')!.position
      const lastHead = head.clone()
      const hips = ['HindRight0', 'HindLeft0'].map(
        (name) => mesh.skeleton.getBoneByName(name)!.position
      )
      const lastHips = hips.map((p) => p.clone())
      let hipJump = 0
      let footJump = 0,
        headJump = 0
      const p = new Vector3()
      let gap = 0,
        penetration = 0,
        inCave = false,
        climbed = false
      for (let frame = 0; frame < 45 * 60; frame++) {
        walker.advance(1 / 60)
        wrists.forEach((point, i) => {
          footJump = Math.max(footJump, point.distanceTo(previous[i]))
          previous[i].copy(point)
        })
        headJump = Math.max(headJump, head.distanceTo(lastHead))
        lastHead.copy(head)
        // 在洞內抬髖時，骨架仍須留在沉木下方。
        hips.forEach((hip, i) => {
          hipJump = Math.max(hipJump, hip.distanceTo(lastHips[i]))
          lastHips[i].copy(hip)
        })
        if (frame % 5 !== 4) continue
        walker.root.updateMatrixWorld(true)
        if (walker.focus.z < -0.38 && walker.focus.y < 0.35) inCave = true
        if (inCave && walker.focus.y > 0.97) climbed = true
        const distances = []
        for (const indices of soles.values()) {
          let nearest = Infinity
          for (const i of indices) {
            mesh.getVertexPosition(i, p)
            const base = earth(p.x, p.z, small)
            const log = landscape.support(p.x, p.z)
            // 在洞內走動時，上方的沉木是屋頂。
            const surface = log > p.y + 0.16 ? base : Math.max(base, log)
            nearest = Math.min(nearest, p.y - surface)
          }
          distances.push(nearest)
        }
        distances.sort((a, b) => a - b)
        gap = Math.max(gap, distances[1])
        penetration = Math.max(penetration, -distances[0])
      }
      expect(footJump).toBeLessThan(0.13)
      expect(hipJump).toBeLessThan(0.1)
      expect(headJump).toBeLessThan(0.02)
      expect(inCave).toBe(true)
      expect(climbed).toBe(true)
      expect(gap).toBeLessThan(0.015)
      expect(penetration).toBeLessThan(0.015)
    } finally {
      walker.dispose()
      landscape.dispose()
      mat.dispose()
    }
  }, 20000)
}
