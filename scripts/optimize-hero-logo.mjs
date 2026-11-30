import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const original = readFileSync('public/logo.png')
const webp = await sharp(original).webp({ lossless:true, effort:6 }).toBuffer()
const a = await sharp(original).ensureAlpha().raw().toBuffer({ resolveWithObject:true })
const b = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject:true })
let alphaChanges = 0, visibleChanges = 0, transparentRgbChanges = 0
if (a.info.width !== b.info.width || a.info.height !== b.info.height) throw new Error('Logo dimensions changed')
for(let i=0;i<a.data.length;i+=4) {
  if(a.data[i+3]!==b.data[i+3]) alphaChanges++
  for(let c=0;c<3;c++) if(a.data[i+c]!==b.data[i+c]) {
    if(a.data[i+3]||b.data[i+3]) visibleChanges++
    else transparentRgbChanges++
  }
}
if(alphaChanges||visibleChanges||webp.length>=original.length) throw new Error('Logo conversion failed visual identity or size check')
const hash = value => createHash('sha256').update(value).digest('hex')
const report = {originalBytes:original.length,webpBytes:webp.length,width:a.info.width,height:a.info.height,
  alphaChanges,visibleChanges,transparentRgbChanges,originalSha256:hash(original),webpSha256:hash(webp)}
writeFileSync('public/hero-logo.webp',webp)
mkdirSync('output',{recursive:true})
writeFileSync('output/hero-logo-lossless-verification.json',JSON.stringify(report,null,2))
console.log(JSON.stringify(report))
