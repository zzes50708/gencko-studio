-- 僅供審查。先核對備份、原表 RLS 與依賴，禁止直接套用至共享庫。
begin;
set local lock_timeout = '3s';
set local search_path = pg_catalog, public;
create temporary view expected_price_projection as
select id, source, species, morph, genes, gender_type, gender_value, birthday,
 case when status = 'ForSale' and to_jsonb(tags) ? '特選' then null else listing_price end as listing_price,
 status, is_breeder, is_hot, image_url, note, created_at, tags, photo_updated_at,
 to_jsonb(images) as images
from public.animals where status in ('ForSale','Sold','SelfKeep','Auction');

do $guard$
begin
  if pg_get_viewdef('public.site_public_animals'::regclass)
     is distinct from pg_get_viewdef('pg_temp.expected_price_projection'::regclass)
     or not exists (
       select 1 from pg_class where oid = 'public.site_public_animals'::regclass
       and reloptions = array['security_barrier=true']
     ) then
    raise exception '公開檢視表與預期基線不同，請停止並重新審查';
  end if;
end;
$guard$;
drop view pg_temp.expected_price_projection;

create or replace view public.site_public_animals with (security_barrier = true) as
select id, source, species, morph, genes, gender_type, gender_value, birthday,
 case when status in ('SelfKeep', 'Auction') then null
      when status = 'ForSale' and to_jsonb(tags) ? '特選' then null else listing_price end as listing_price,
 status, is_breeder, is_hot, image_url, note, created_at, tags, photo_updated_at,
 to_jsonb(images) as images
from public.animals where status in ('ForSale','Sold','SelfKeep','Auction');


-- 未發布草案。僅在已核對的舊庫存模型中使用，不變更任何 GRANT。

set local lock_timeout = '3s';
set local search_path = pg_catalog;
lock table public.inventory in access exclusive mode;

do $guard$
declare
  base oid := 'public.inventory'::regclass;
  owner_id oid;
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception '需要 PostgreSQL 15 以上';
  end if;
  select relowner into strict owner_id from pg_class where oid=base and relkind='r'
    and relrowsecurity and not relforcerowsecurity;
  if (select count(*) from pg_policy where polrelid=base) <> 1
    or not exists (select 1 from pg_policy where polrelid=base and polcmd='*'
      and polpermissive and polroles=array[0::oid] and pg_get_expr(polqual,polrelid)='true')
    or (select count(*) from pg_class c where c.oid in
      ('public.view_incoming'::regclass,'public.view_sold'::regclass,'public.view_listed'::regclass)
      and c.relkind='v' and c.relowner=owner_id and c.reloptions is null
      and exists (select from pg_rewrite r join pg_depend d
        on d.classid='pg_rewrite'::regclass and d.objid=r.oid
        where r.ev_class=c.oid and d.refclassid='pg_class'::regclass and d.refobjid=base)) <> 3
    or exists (select from pg_roles where rolname in ('anon','authenticated')
      and (rolsuper or rolbypassrls or pg_has_role(oid,owner_id,'USAGE')))
    or not has_table_privilege('authenticated',base,'SELECT')
    or not has_function_privilege('authenticated','private.shop_collection_access()','EXECUTE')
    or not exists (select from pg_proc where oid='private.shop_collection_access()'::regprocedure
      and prosecdef and prorettype='bool'::regtype)
  then raise exception '舊庫存基線不符，停止套用'; end if;
end;
$guard$;

-- 與原本的寬鬆政策取交集，避免新增權限。
create policy legacy_inventory_anon_read on public.inventory
  as restrictive for select to anon using (false);
create policy legacy_inventory_member_read on public.inventory
  as restrictive for select to authenticated
  using ((select private.shop_collection_access()));

-- 只有這兩個檢視表改採呼叫者權限。公開標價仍由 view_listed 原定義提供。
alter view public.view_incoming set (security_invoker=true);
alter view public.view_sold set (security_invoker=true);


-- 僅供隔離審查。先套用舊庫存讀取草案，未納入自動遷移。

set local lock_timeout='3s';
set local search_path=pg_catalog;
lock table public.inventory in access exclusive mode;
do $guard$
declare
  base oid := 'public.inventory'::regclass;
  owner_id oid;
begin
  select relowner into strict owner_id from pg_class where oid=base and relkind='r'
    and relrowsecurity and not relforcerowsecurity;
  if (select count(*) from pg_policy where polrelid=base) <> 3
    or (select count(*) from pg_policy where polrelid=base and not polpermissive and polcmd='r'
      and ((polname='legacy_inventory_anon_read' and polroles=array['anon'::regrole::oid]
        and pg_get_expr(polqual,polrelid)='false')
      or (polname='legacy_inventory_member_read' and polroles=array['authenticated'::regrole::oid]
        and pg_get_expr(polqual,polrelid) like '%private.shop_collection_access()%'))) <> 2
    or not exists(select from pg_policy where polrelid=base and polcmd='*' and polpermissive
      and polroles=array[0::oid] and pg_get_expr(polqual,polrelid)='true')
    or (select count(*) from pg_class c where c.oid in ('public.view_incoming'::regclass,
        'public.view_sold'::regclass,'public.view_listed'::regclass)
      and c.relkind='v' and c.relowner=owner_id
      and case when c.relname='view_listed' then c.reloptions is null
               else c.reloptions=array['security_invoker=true'] end
      and exists(select from pg_rewrite r join pg_depend d on d.classid='pg_rewrite'::regclass
        and d.objid=r.oid where r.ev_class=c.oid and d.refclassid='pg_class'::regclass
        and d.refobjid=base)) <> 3
    or exists(select from pg_trigger where not tgisinternal and tgrelid in
      (base,'public.view_incoming'::regclass,'public.view_sold'::regclass,'public.view_listed'::regclass))
    or exists(select from pg_rewrite where rulename<>'_RETURN' and ev_class in
      (base,'public.view_incoming'::regclass,'public.view_sold'::regclass,'public.view_listed'::regclass))
    or exists(select from pg_inherits where inhparent=base or inhrelid=base)
    or not has_function_privilege('authenticated','private.shop_collection_access()','EXECUTE')
    or exists(select from pg_roles where rolname in ('anon','authenticated')
       and (rolsuper or rolbypassrls or pg_has_role(oid,owner_id,'USAGE')))
  then raise exception '寫入基線不符，停止套用'; end if;
end;
$guard$;

-- 拒絕函式不讀寫資料，也不提升執行者權限。
create function private.reject_legacy_inventory_write() returns trigger
language plpgsql security invoker set search_path='' as $body$
begin
  raise exception using errcode='42501', message='舊庫存寫入僅限合格管理員';
end;
$body$;
revoke all on function private.reject_legacy_inventory_write() from public, anon, authenticated;

-- 三個可自動更新的檢視表會將操作轉交來源表。清空操作不受 RLS 保護。
create trigger legacy_inventory_write_guard
before insert or update or delete or truncate on public.inventory
for each statement when (
  case current_user
    when 'anon' then true
    when 'authenticated' then private.shop_collection_access() is not true
    else false
  end
) execute function private.reject_legacy_inventory_write();
commit;
