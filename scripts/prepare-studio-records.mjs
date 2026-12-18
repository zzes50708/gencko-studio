import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {publicStudioRecords} from '../utils/public-studio-records.mjs'
const source=process.argv[2]
if(!source) throw new Error('請指定工作區外的已審核 JSON 資料檔')
const report=publicStudioRecords(JSON.parse(readFileSync(source,'utf8')))
for(const profile of report.profiles) {
  for(const path of [profile.video,...profile.parents.map(parent=>parent.photo)]) {
    if(path && !existsSync('public'+path)) throw new Error('缺少已審核媒體 '+path)
  }
}
const out=process.argv.includes('--publish-local')?'data/studio-records.json':'.scratch/studio-records-preview.json'
writeFileSync(out,JSON.stringify(report,null,2)+'\n')
console.log(out,report.profiles.length,'筆公開個體資料，',report.trends.length,'組月統計')
