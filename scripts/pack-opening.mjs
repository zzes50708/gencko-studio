import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const source=readFileSync('public/models/gecko-tripo.glb')
const hash=createHash('sha256').update(source).digest('hex')
const length=source.readUInt32LE(12)
const json=JSON.parse(source.toString('utf8',20,20+length))
const [points,indices]=json.accessors
if (points.componentType!==5123 || indices.componentType!==5125 || json.bufferViews[0].byteStride!==8 ||
    json.bufferViews[1].byteOffset!==points.count*8 || source.length!==28+length+points.count*8+indices.count*4)
  throw new Error('模型格式已變更，請重新核對打包設定')
// 同分量差分後再壓縮，保留每個頂點與三角形的原始次序。
const start=source.byteOffset+28+length
const vertices=new Uint16Array(source.buffer,start,points.count*4)
const faces=new Uint32Array(source.buffer,start+points.count*8,indices.count)
for(let i=vertices.length-1;i>=4;i--) vertices[i]-=vertices[i-4]
for(let i=faces.length-1;i>=1;i--) faces[i]-=faces[i-1]
const file='gecko-'+hash.slice(0,12)+'.bin'
writeFileSync('public/models/'+file,gzipSync(source,{level:9}))
writeFileSync('components/hero-preview/packed.json',JSON.stringify({file,hash,offset:28+length,vertices:vertices.length,indices:faces.length})+'\n')
