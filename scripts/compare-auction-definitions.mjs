// 僅產生唯讀 SQL。比對本機測試快照，不連線、不輸出交易內容或函式原文。
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const rows = JSON.parse(readFileSync(new URL('../tests/fixtures/auction-schema.json', import.meta.url), 'utf8'))
const values = rows.filter(row => row.kind === 'function').map(({ name, definition }) => {
  if (!/^(private|public)\.[a-z0-9_]+$/.test(name) || !definition.startsWith('CREATE OR REPLACE FUNCTION ' + name + '('))
    throw new Error('快照函式名稱與定義不符，請先人工確認')
  const digest = createHash('sha256').update(definition.replaceAll('\r\n', '\n').trim()).digest('hex')
  return "('" + name + "', '" + digest + "')"
})
if (!values.length) throw new Error('缺少本機交易函式')
console.log(`-- 比對函式定義，保留內部空白及字串。差異需人工覆核，不能直接套用舊版。
with expected(name, digest) as (values
${values.join(',\n')}
), actual as (
  select n.nspname || '.' || p.proname as name,
    encode(sha256(convert_to(btrim(replace(pg_get_functiondef(p.oid), E'\\r\\n', E'\\n'), E' \\r\\n\\t'), 'UTF8')), 'hex') as digest
  from pg_proc p join pg_namespace n on p.pronamespace = n.oid
  where p.prokind = 'f' and n.nspname || '.' || p.proname in (select name from expected)
)
select e.name,
  case when count(a.name) = 0 then 'MISSING'
       when count(a.name) > 1 then 'OVERLOAD'
       when bool_and(a.digest = e.digest) then 'MATCH'
       else 'REVIEW' end as result
from expected e left join actual a on a.name = e.name
group by e.name, e.digest order by result, e.name;`)
