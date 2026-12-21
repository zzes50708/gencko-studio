// Execute repository migrations in an ephemeral local PostgreSQL instance.
// No DATABASE_URL, production credentials or remote database connections are accepted.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:net'
import { execFileSync } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'

const runtime = path.resolve('scripts/auction-pg-runtime')
fs.mkdirSync('output/auction-pg-runtime', { recursive: true })
const requireRuntime = createRequire(path.join(runtime, 'package.json'))
const { Client } = requireRuntime('pg')
const { initdb, pg_ctl } = await import(pathToFileURL(requireRuntime.resolve('@embedded-postgres/windows-x64')).href)
const reserve = createServer()
await new Promise((resolve, reject) => { reserve.once('error', reject); reserve.listen(0, '127.0.0.1', resolve) })
const port = reserve.address().port
await new Promise((resolve) => reserve.close(resolve))
const directory = path.resolve(`output/auction-pg-runtime/permissions-${Date.now()}-${randomUUID()}`)
const connections = []
const checks = []
const provenance = []
const ids = { admin: randomUUID(), member: randomUUID(), lineAdmin: randomUUID() }
let started = false
const runBinary = (binary, args) => execFileSync(binary, args, { windowsHide: true, stdio: 'ignore' })
async function connect(role = 'postgres', uid) {
  const client = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres' })
  await client.connect()
  connections.push(client)
  await client.query("set statement_timeout='8s'; set lock_timeout='6s'")
  await client.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: uid, auction_admin: true })])
  assert.ok(['postgres', 'anon', 'authenticated'].includes(role))
  await client.query(`set role ${role}`)
  return client
}
async function check(name, run) { await run(); checks.push(name); console.log(`通過：${name}`) }
const denied = (run) => assert.rejects(run, (error) => error.code === '42501')
function readMigration(file) {
  const sql = fs.readFileSync(`supabase/migrations/${file}`, 'utf8')
  provenance.push({ file, sha256: createHash('sha256').update(sql).digest('hex') })
  return sql
}
try {
  runBinary(initdb, ['-D', directory, '-U', 'postgres', '-A', 'trust', '--encoding=UTF8', '--locale=C'])
  runBinary(pg_ctl, ['-D', directory, '-l', path.join(directory, 'server.log'), '-o', `-h 127.0.0.1 -p ${port} -c max_connections=32 -c shared_buffers=16MB`, '-w', 'start'])
  started = true
  const control = await connect()
  await control.query(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create schema private;
    grant usage on schema public to anon, authenticated;
    create table auth.users(id uuid primary key, raw_app_meta_data jsonb not null default '{}');
    create table auth.identities(user_id uuid, provider text);
    create function auth.uid() returns uuid language sql stable as $$
      select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
    $$;
    create table public.animals (
      id text primary key, source text, species text, morph text, genes jsonb, gender_type text,
      gender_value text, birthday date, listing_price numeric, status text, is_breeder boolean,
      is_hot boolean, image_url text, note text, created_at timestamptz, tags jsonb,
      photo_updated_at timestamptz, images jsonb, cost_price numeric, buyer_name text
    );
    create table public.articles(id text primary key,title text,category text,summary text,content text,
      image_url text,author text,status text,publish_date date,keywords text,faq jsonb);
    create table public.genetic_pages(id text,name text,image_url text,warning text,brief text,
      detail text,source text,english_name text,inheritance_mode text,discovery_year text,original_breeder text);
    create table public.merchandise(item_id text,name text,description text,price numeric,
      image_url text,category text,available boolean,external_link text);
    create table public.config(id text,text text,url text);
    alter table public.animals enable row level security;
    alter table public.articles enable row level security;
    revoke all on public.animals, public.articles from public, anon, authenticated;
  `)
  const snapshotPath = 'tests/fixtures/auction-schema.json'
  const snapshotText = fs.readFileSync(snapshotPath, 'utf8')
  provenance.push({ file: snapshotPath, sha256: createHash('sha256').update(snapshotText).digest('hex') })
  const adminDefinition = JSON.parse(snapshotText).find((row) => row.kind === 'function' && row.name.includes('auction_require_admin'))
  assert.ok(adminDefinition?.definition, 'Missing exported admin function')
  await control.query(adminDefinition.definition)
  for (const file of [
    '20261104062020_site_public_projection.sql',
    '20261104063633_remove_unused_admin_access.sql',
    '20261111100210_shop_collection_management.sql',
    '20261112023636_shop_collection_breeder_cover_only.sql',
    '20261112031437_shared_pet_only_collection.sql',
    '20261201100411_public_featured_animal_price_and_gallery.sql'
  ]) await control.query(readMigration(file))
  for (const [name, uid] of Object.entries(ids)) {
    await control.query('insert into auth.users values ($1,$2)', [uid, { auction_admin: name !== 'member' }])
    await control.query('insert into auth.identities values ($1,$2)', [uid, name === 'lineAdmin' ? 'custom:line-oauth' : 'google'])
  }
  for (const [id, status] of [['SALE','ForSale'],['SOLD','Sold'],['BREEDER','SelfKeep'],['AUCTION','Auction'],['RESERVED','Reserved'],['HIDDEN','Hidden']]) {
    await control.query(`insert into public.animals(id,species,morph,status,image_url,cost_price,buyer_name)
      values($1,'豹紋守宮','隔離測試',$2,'/logo.png',100,'PRIVATE_FIXTURE')`, [id, status])
  }
  await control.query(
    'update public.animals set tags = $1::jsonb, images = $2::jsonb, listing_price = 1200 where id in (\'SALE\', \'SOLD\')',
    [JSON.stringify(['特選']), JSON.stringify(['/logo.png', '/second-photo.webp'])]
  )
  await control.query("insert into public.articles(id,title,content,status) values ('PUBLIC','公開測試','<p>fixture</p>','Published'),('DRAFT','草稿測試','PRIVATE_FIXTURE','Draft')")
  const anon = await connect('anon')
  const member = await connect('authenticated', ids.member)
  const admin = await connect('authenticated', ids.admin)
  const otherAdmin = await connect('authenticated', ids.admin)
  const lineAdmin = await connect('authenticated', ids.lineAdmin)
  const document = { format: 'gencko-shop-collections', version: 1, groups: [], covers: { 豹紋守宮: 'BREEDER', 肥尾守宮: '' } }
  const save = (client, value, revision) => client.query('select public.save_shop_collections($1::jsonb,$2) result', [JSON.stringify(value), revision])
  await check('匿名公開投影遵守刊登狀態，且不含成本與買家欄位', async () => {
    const result = await anon.query('select * from public.site_public_animals order by id')
    assert.deepEqual(result.rows.map((row) => row.id), ['AUCTION','BREEDER','SALE','SOLD'])
    assert.ok(!result.fields.some((field) => ['cost_price','buyer_name'].includes(field.name)))
    const featuredSale = result.rows.find((row) => row.id === 'SALE')
    const featuredSold = result.rows.find((row) => row.id === 'SOLD')
    assert.equal(featuredSale.listing_price, null)
    assert.deepEqual(featuredSale.images, ['/logo.png', '/second-photo.webp'])
    assert.equal(Number(featuredSold.listing_price), 1200)
    assert.deepEqual((await anon.query('select id from public.site_public_articles')).rows, [{ id: 'PUBLIC' }])
  })
  await check('匿名及一般會員無法讀原表或寫入公開投影', async () => {
    for (const client of [anon, member]) {
      await denied(() => client.query('select * from public.animals'))
      await denied(() => client.query('select * from public.articles'))
      await denied(() => client.query("update public.site_public_animals set morph='TEST' where id='SALE'"))
    }
  })
  await check('一般會員及 LINE 管理員不能偽造 Google 管理資格', async () => {
    assert.equal((await member.query('select public.shop_collection_access() allowed')).rows[0].allowed, false)
    assert.equal((await lineAdmin.query('select public.shop_collection_access() allowed')).rows[0].allowed, false)
    assert.equal((await admin.query('select public.shop_collection_access() allowed')).rows[0].allowed, true)
    await denied(() => save(member, document, 0))
    await denied(() => save(lineAdmin, document, 0))
    await denied(() => save(anon, document, 0))
  })
  await check('分類 RLS 允許公開閱讀，所有前台角色皆不能直接改表或讀私人歷史', async () => {
    for (const client of [anon, member, admin]) {
      assert.equal((await client.query('select revision from public.shop_collection_settings')).rows[0].revision, 0)
      await denied(() => client.query("update public.shop_collection_settings set revision=9 where id='default'"))
      await denied(() => client.query('select * from private.shop_collection_history'))
    }
  })
  await check('兩位管理程序同時儲存只有一筆成功，舊版請求不覆寫新版', async () => {
    const results = await Promise.allSettled([save(admin, document, 0), save(otherAdmin, document, 0)])
    assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1)
    assert.equal(results.find((item) => item.status === 'rejected').reason.code, '40001')
    assert.equal((await anon.query('select revision from public.shop_collection_settings')).rows[0].revision, 1)
    assert.equal((await control.query('select count(*)::int n from private.shop_collection_history')).rows[0].n, 1)
  })
  await check('不合法封面與格式回滾，不增加版本或歷史', async () => {
    await assert.rejects(() => save(admin, { ...document, covers: { ...document.covers, 豹紋守宮: 'HIDDEN' } }, 1), (error) => error.code === '22023')
    await assert.rejects(() => save(admin, { ...document, version: 99 }, 1), (error) => error.code === '22023')
    assert.equal((await anon.query('select revision from public.shop_collection_settings')).rows[0].revision, 1)
    assert.equal((await control.query('select count(*)::int n from private.shop_collection_history')).rows[0].n, 1)
  })
  await control.query(readMigration('20261201100927_animals_admin_access.sql'))
  await check('最新庫存 RLS 僅允許已驗證的 Google 管理員讀寫', async () => {
    await denied(() => anon.query('select id from public.animals'))
    for (const client of [member, lineAdmin]) {
      assert.equal((await client.query('select * from public.animals')).rowCount, 0)
      assert.equal((await client.query("update public.animals set morph='DENIED'")).rowCount, 0)
      await denied(() => client.query("insert into public.animals(id) values ('DENIED')"))
    }
    assert.equal((await admin.query("update public.animals set morph='OK' where id='HIDDEN' returning id")).rowCount, 1)
    assert.equal((await anon.query("select * from public.site_public_animals where id='HIDDEN'")).rowCount, 0)
  })
  fs.writeFileSync('output/public-data-permissions-results.json', JSON.stringify({ passed: checks, provenance, limitations: ['隔離 PostgreSQL 使用精簡結構與虛構資料；直接執行列出的遷移', '不代表正式資料庫部署狀態、Supabase Auth 或 LINE 真實登入驗收'] }, null, 2))
  console.log(`公開投影／RLS／分類交易 ${checks.length} 項通過`)
} finally {
  await Promise.allSettled(connections.map((client) => client.end()))
  if (started) runBinary(pg_ctl, ['-D', directory, '-m', 'fast', '-w', 'stop'])
}
