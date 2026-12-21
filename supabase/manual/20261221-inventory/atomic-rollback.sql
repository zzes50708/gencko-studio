-- 僅回復寫入防護。這將恢復原有寬鬆寫入行為，必須先隔離使用者流量。
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog;
lock table public.inventory in access exclusive mode;
do $guard$
begin
  if not exists (
    select from pg_trigger t join pg_proc p on p.oid=t.tgfoid
    where t.tgrelid='public.inventory'::regclass and t.tgname='legacy_inventory_write_guard'
      and not t.tgisinternal and t.tgenabled='O' and t.tgtype=62
      and p.oid='private.reject_legacy_inventory_write()'::regprocedure
      and not p.prosecdef and pg_get_triggerdef(t.oid) like '%private.shop_collection_access()%'
  ) then raise exception '寫入防護狀態不符，停止回復'; end if;
end;
$guard$;
drop trigger legacy_inventory_write_guard on public.inventory;
drop function private.reject_legacy_inventory_write();


-- 回復會重新公開歷史價格，必須先隔離公開流量。只供受控演練。

set local lock_timeout = '3s';
set local search_path = pg_catalog;
lock table public.inventory in access exclusive mode;
do $guard$
begin
  if (select count(*) from pg_policy where polrelid='public.inventory'::regclass) <> 3
    or (select count(*) from pg_policy where polrelid='public.inventory'::regclass
      and not polpermissive and polcmd='r' and (
        (polname='legacy_inventory_anon_read' and polroles=array['anon'::regrole::oid]
           and pg_get_expr(polqual,polrelid)='false')
        or (polname='legacy_inventory_member_read' and polroles=array['authenticated'::regrole::oid]
           and pg_get_expr(polqual,polrelid) like '%private.shop_collection_access()%')
      )) <> 2
    or (select count(*) from pg_class where oid in
      ('public.view_incoming'::regclass,'public.view_sold'::regclass)
      and reloptions=array['security_invoker=true']) <> 2
  then raise exception '修復狀態不符，停止回復'; end if;
end;
$guard$;
alter view public.view_sold reset (security_invoker);
alter view public.view_incoming reset (security_invoker);
drop policy legacy_inventory_member_read on public.inventory;
drop policy legacy_inventory_anon_read on public.inventory;


-- 僅供審查。先核對備份、原表 RLS 與依賴，禁止直接套用至共享庫。

set local lock_timeout = '3s';
set local search_path = pg_catalog, public;
create temporary view expected_price_projection as
select id, source, species, morph, genes, gender_type, gender_value, birthday,
 case when status in ('SelfKeep', 'Auction') then null
      when status = 'ForSale' and to_jsonb(tags) ? '特選' then null else listing_price end as listing_price,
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
 case when status = 'ForSale' and to_jsonb(tags) ? '特選' then null else listing_price end as listing_price,
 status, is_breeder, is_hot, image_url, note, created_at, tags, photo_updated_at,
 to_jsonb(images) as images
from public.animals where status in ('ForSale','Sold','SelfKeep','Auction');
commit;
