import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// 只比較網格連接方式。關節展開會改變頂點座標，但不應改變任何三角面。
function readMesh(name: string) {
  const data = readFileSync(new URL('../public/models/' + name + '.glb', import.meta.url))
  const jsonEnd = 20 + data.readUInt32LE(12)
  const model = JSON.parse(data.toString('utf8', 20, jsonEnd))
  const part = model.meshes[0].primitives[0]
  const indices = model.accessors[part.indices]
  const view = model.bufferViews[indices.bufferView]
  const start = jsonEnd + 8 + (view.byteOffset ?? 0) + (indices.byteOffset ?? 0)
  const bytes = indices.componentType === 5123 ? 2 : 4
  function attribute(name: string) {
    const acc = model.accessors[part.attributes[name]]
    const buffer = model.bufferViews[acc.bufferView]
    const offset = jsonEnd + 8 + (buffer.byteOffset ?? 0) + (acc.byteOffset ?? 0)
    return data.subarray(offset, offset + buffer.byteLength)
  }
  return {
    attribute,
    headIndex: model.skins?.[0]?.joints.findIndex((i: number) => model.nodes[i].name === 'Spine00'),
    vertices: model.accessors[part.attributes.POSITION].count,
    faces: data.subarray(start, start + indices.count * bytes),
    joints: model.skins?.[0]?.joints.length,
    weights: model.accessors[part.attributes.WEIGHTS_0]?.count
  }
}

for (const suffix of ['', '-mobile']) {
  it(`飼養指南的${suffix ? '手機' : '桌機'}版整隻守宮沿用 hero-lab 的三角面並完成綁骨`, () => {
    const source = readMesh('gecko-tripo' + suffix)
    const walker = readMesh('care-tripo' + suffix)
    expect(walker.vertices).toBe(source.vertices)
    expect(walker.faces.equals(source.faces)).toBe(true)
    expect(walker.joints).toBe(41)
    expect(walker.weights).toBe(walker.vertices)
  })

  it(`${suffix ? '手機' : '桌機'}版左右臉頰、眼周與下顎只跟隨頭骨`, () => {
    const mesh = readMesh('care-tripo' + suffix)
    const points = mesh.attribute('POSITION')
    const joints = mesh.attribute('JOINTS_0')
    const weights = mesh.attribute('WEIGHTS_0')
    let left = 0,
      right = 0,
      affected = 0
    for (let i = 0; i < mesh.vertices; i++) {
      const d = -points.readFloatLE(i * 12)
      const y = points.readFloatLE(i * 12 + 4)
      const z = points.readFloatLE(i * 12 + 8)
      // 排除頭部下方的前掌及兩旁上臂。
      if (d > 0.347 || y < 0.114 || Math.abs(z) > 0.145) continue
      if (z < 0) left++
      else right++
      if (joints[i * 4] !== mesh.headIndex || weights.readFloatLE(i * 16) !== 1) affected++
    }
    expect(Math.min(left, right)).toBeGreaterThan(1000)
    expect(affected).toBe(0)
  })
}
