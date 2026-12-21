-- 僅讀系統目錄。請使用 PostgreSQL 17、預設 public 可見的搜尋路徑。
-- 指紋包含與修復相關的定義；任何差異都要停下人工核對，不自動執行 DDL。
with objects as (
  select c.* from pg_catalog.pg_class c
  where relnamespace='public'::regnamespace
    and relname in ('animals','site_public_animals','inventory','view_incoming','view_sold','view_listed')
), roles as (
  select oid,rolname,rolsuper,rolbypassrls from pg_catalog.pg_roles
  where rolname in ('anon','authenticated')
), components as (
  select 'relation' k, jsonb_build_array(relname,relkind,reloptions,relrowsecurity,relforcerowsecurity,
    case when relkind='v' then pg_get_viewdef(oid) end)::text v from objects
  union all
  select 'policy',jsonb_build_array(c.relname,case when p.polcmd='r' then p.polname end,
    p.polpermissive,p.polcmd,array(select r::regrole::text from unnest(p.polroles) r order by 1),
    pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))::text
  from pg_policy p join objects c on c.oid=p.polrelid
  union all
  select 'trigger',jsonb_build_array(t.tgenabled,pg_get_triggerdef(t.oid))::text
  from pg_trigger t join objects c on c.oid=t.tgrelid
  where not t.tgisinternal and c.relname in ('inventory','view_incoming','view_sold','view_listed')
  union all
  select 'function',jsonb_build_array(proname,prosecdef,proconfig,provolatile,prorettype::regtype::text,
    lanname,replace(prosrc,chr(13),''))::text
  from pg_proc p join pg_language l on l.oid=p.prolang
  where pronamespace=to_regnamespace('private')
    and proname in ('auction_require_admin','shop_collection_access','reject_legacy_inventory_write')
    and pronargs=0
), gate as (
  select current_setting('server_version_num')::int between 170000 and 179999
    and (select count(*) from objects)=6 and (select count(*) from roles)=2
    and not exists(select from roles r cross join objects c
      where r.rolsuper or r.rolbypassrls or pg_has_role(r.oid,c.relowner,'USAGE'))
    and (select count(distinct relowner) from objects
      where relname in ('inventory','view_incoming','view_sold','view_listed'))=1
    and (select bool_and(has_any_column_privilege(r.oid,c.oid,'SELECT')=(r.rolname='authenticated'))
      from roles r cross join objects c where c.relname='animals')
    and (select count(distinct rw.ev_class) from pg_rewrite rw
      join pg_depend d on d.classid='pg_rewrite'::regclass and d.objid=rw.oid
      where d.refclassid='pg_class'::regclass and d.refobjid=to_regclass('public.inventory'))=3
    and not exists(select from pg_inherits where inhparent=to_regclass('public.inventory')
      or inhrelid=to_regclass('public.inventory'))
    and not exists(select from pg_rewrite r join objects c on c.oid=r.ev_class
      where r.rulename<>'_RETURN')
    and (select count(*) from roles r cross join objects c
      cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) g
      where c.relname in ('inventory','view_incoming','view_sold','view_listed')
        and has_table_privilege(r.oid,c.oid,g))=64
    and (select bool_and(has_table_privilege(r.oid,c.oid,'SELECT'))
      from roles r cross join objects c where c.relname='site_public_animals')
    and (select bool_and(has_schema_privilege(r.oid,to_regnamespace('private'),'USAGE')=(r.rolname='authenticated')
      and (r.rolname<>'authenticated' or has_function_privilege(r.oid,
        to_regprocedure('private.shop_collection_access()'),'EXECUTE'))) from roles r)
    and not exists(select from roles r where has_function_privilege(r.oid,
      to_regprocedure('private.reject_legacy_inventory_write()'),'EXECUTE'))
    as valid
), signature as (
  select encode(sha256(convert_to(string_agg(k||v,chr(10) order by k collate "C",v collate "C"),'UTF8')),'hex') as digest
  from components
)
select case
  when valid is not true then 'STOP'
  when digest='afa83ec9bc087be53427d06245aebd37ce175de582d4374b8d24bb155b2a2867' then 'BASELINE'
  when digest='6d73d9074bd864c80b6e9ea984c6828404b8e086a6a0b3877a85068841a506a7' then 'APPLIED'
  else 'STOP' end as state, digest
from signature cross join gate;
