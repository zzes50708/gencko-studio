import { readFileSync, writeFileSync } from 'node:fs'
const load = name => JSON.parse(readFileSync(`output/runtime-diagnosis/${name}.heapsnapshot`,'utf8'))
const before = load('before'), after = load('after')
const fields = after.snapshot.meta.node_fields, stride = fields.length
const typeNames = after.snapshot.meta.node_types[0], edgeFields = after.snapshot.meta.edge_fields
const edgeStride = edgeFields.length, edgeTypes = after.snapshot.meta.edge_types[0]
const ids = new Set()
for (let i=0;i<before.nodes.length;i+=stride) ids.add(before.nodes[i+fields.indexOf('id')])
const count = after.nodes.length/stride, incoming = new Array(count)
let edgeOffset = 0
for(let from=0;from<count;from++) {
  const edges = after.nodes[from*stride+fields.indexOf('edge_count')]
  for(let k=0;k<edges;k++,edgeOffset+=edgeStride) {
    const type = edgeTypes[after.edges[edgeOffset]]
    if(type==='weak' || (type !== 'element' && type !== 'hidden' && /part of key|ephemeron/.test(after.strings[after.edges[edgeOffset+1]] || ''))) continue
    const to = after.edges[edgeOffset+2]/stride
    ;(incoming[to] ||= []).push([from,edgeOffset])
  }
}
const label = i => `${typeNames[after.nodes[i*stride]]}:${after.strings[after.nodes[i*stride+1]]}#${after.nodes[i*stride+2]}`
function path(target) {
  const queue = [target], visited = new Set(queue), next = new Map()
  for(let cursor=0;cursor<queue.length;cursor++) {
    const to=queue[cursor]
    if(to===0) {
      const result=[]
      for(let node=0;node!==target;) {
        const [child,e]=next.get(node), type=edgeTypes[after.edges[e]]
        result.push({node:label(node),edge: ['element','hidden'].includes(type)?after.edges[e+1]:after.strings[after.edges[e+1]]})
        node=child
      }
      result.push({node:label(target)})
      return result
    }
    for(const [from,e] of incoming[to]||[]) if(!visited.has(from)) {
      visited.add(from);next.set(from,[to,e]);queue.push(from)
    }
  }
}
const targets=[]
for(let i=0;i<count;i++) {
  const name=after.strings[after.nodes[i*stride+1]]
  if((name==='WebGL2RenderingContext'||name.startsWith('HTMLCanvasElement')) && !ids.has(after.nodes[i*stride+2])) {
    targets.push({target:label(i),path:path(i)})
    if(targets.length>=5) break
  }
}
writeFileSync('output/runtime-diagnosis/retainers.json',JSON.stringify(targets,null,2))
console.log(JSON.stringify(targets,null,2))
