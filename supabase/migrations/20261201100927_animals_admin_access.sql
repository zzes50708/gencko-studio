-- Promote to a migration after gencko-admin uses a verified Supabase admin session
-- and the public featured-price migration has been applied.
begin;

do $inventory_preflight$
begin
  if not exists (
    select 1 from auth.users u join auth.identities i on i.user_id = u.id
    where i.provider = 'google' and u.raw_app_meta_data->'auction_admin' = 'true'::jsonb
  ) then
    raise exception 'No Google inventory administrator is configured';
  end if;
end;
$inventory_preflight$;

do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'animals') then
    raise exception 'Review existing animals policies before applying this migration';
  end if;
end;
$$;

alter table public.animals enable row level security;
revoke all on table public.animals from public, anon, authenticated;
grant select, insert, update, delete on table public.animals to authenticated;

create policy "Inventory administrators can manage animals"
  on public.animals
  for all
  to authenticated
  using ((select private.shop_collection_access()))
  with check ((select private.shop_collection_access()));

commit;
