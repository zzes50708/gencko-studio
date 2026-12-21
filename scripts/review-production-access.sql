-- 正式庫唯讀盤點，無業務資料、憑證或政策變更。請在 Supabase SQL Editor 分段執行。
-- 1. 已套用的遷移。與 supabase/migrations 逐檔比對，勿直接整批重播。
select version from supabase_migrations.schema_migrations order by version desc;

-- 2. 表、檢視表、分割表、外部表與物化檢視表的有效權限，含透過 PUBLIC 繼承的授權。
-- 表級 GRANT 仍受 RLS 約束。欄位授權另列，空白不代表政策已通過。
select n.nspname as schema_name,c.relname as object_name,c.relkind,c.relrowsecurity as rls,
 c.relforcerowsecurity as forced_rls,c.reloptions,r.role_name,
 has_schema_privilege(r.role_name,n.oid,'USAGE') as schema_access,
 has_table_privilege(r.role_name,c.oid,'SELECT') as full_select,
 has_any_column_privilege(r.role_name,c.oid,'INSERT,UPDATE') as can_write_columns,
 has_table_privilege(r.role_name,c.oid,'DELETE,TRUNCATE,TRIGGER,REFERENCES') as other_writes,
 (select string_agg(a.attname,', ' order by a.attnum) from pg_attribute a
  where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
  and has_column_privilege(r.role_name,c.oid,a.attnum,'SELECT')) as readable_columns
from pg_class c join pg_namespace n on n.oid=c.relnamespace
cross join (values ('anon'::name),('authenticated'::name)) r(role_name)
where n.nspname in ('public','private','storage') and c.relkind in ('r','p','v','m','f')
order by 1,2,7;

-- 3. 核對讀、寫、刪除及新增資料限制，留意多條 permissive 政策會以 OR 組合。
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname in ('public','private','storage') order by 1,2,3;

-- 4. 可執行的 RPC 與定義者權限。僅輸出 search_path，不輸出函式內文。
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,
 p.prosecdef as security_definer,
 (select setting from unnest(p.proconfig) setting where setting like 'search_path=%' limit 1) as search_path,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as member_exec
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','private') and p.prokind in ('f','p') order by 1,2,3;

-- 5. 核對公開檢視表的欄位與公開條件。
select viewname,definition from pg_views where schemaname='public' order by viewname;

-- 6. 核對具 Google 身分與管理員標記的人數。不列出帳號。
select count(distinct u.id) as google_inventory_admins
from auth.users u join auth.identities i on i.user_id=u.id
where i.provider='google' and u.raw_app_meta_data->'auction_admin'='true'::jsonb;
