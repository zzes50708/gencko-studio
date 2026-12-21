-- 僅供 verify.py 的拋棄式容器，不是平台安裝腳本。
create role anon; create role authenticated; create role visitor login noinherit;
grant anon,authenticated to visitor;
create schema auth; create schema private;
grant usage on schema private to authenticated;
create table auth.users(id uuid primary key,raw_app_meta_data jsonb);
create table auth.identities(user_id uuid,provider text);
create function auth.uid() returns uuid language sql stable as $$
  select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid $$;
create table public.inventory(id text primary key, species text, morph text, gender_type text,
  gender_value text,birthday text,genes text,source text,is_hot text,image_url text,note text,
  status text,listing_price text,cost_price text,sold_price text);
alter table public.inventory enable row level security;
create policy fixture_legacy_all on public.inventory for all to public using(true) with check (true);
create view public.view_incoming as select id,morph,genes,gender_type,gender_value,birthday,cost_price,
  source,species,status from public.inventory where status='NotForSale' or status is null;
create view public.view_sold as select id,morph,species,sold_price,image_url,status from public.inventory where status='Sold';
create view public.view_listed as select id,morph,species,listing_price,status,image_url,is_hot,note
  from public.inventory where status='ForSale' or status='Reserved';
grant usage on schema public to anon,authenticated;
grant all on public.inventory,public.view_sold,public.view_incoming,public.view_listed to anon,authenticated;
insert into public.inventory(id,status,morph,cost_price,listing_price,sold_price,note)
  select 'T'||n,s,'mock',(100+n)::text,(200+n)::text,(300+n)::text,'fixture'
  from unnest(array['SelfKeep','Auction','ForSale','Reserved','NotForSale',null,'Sold']) with ordinality t(s,n);
create table public.animals(id text, source text, species text,morph text,genes jsonb,gender_type text,
  gender_value text,birthday date,listing_price numeric,status text,is_breeder boolean,is_hot boolean,
  image_url text,note text,created_at timestamptz,tags jsonb,photo_updated_at timestamptz,images jsonb);
insert into public.animals(id,status,listing_price,note,tags)
  select id,status,listing_price::numeric,note,'[]' from public.inventory;
insert into public.animals(id,status,listing_price,tags) values('T8','ForSale',888,'["特選"]');
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||n)::uuid,jsonb_build_object('auction_admin',n>1) from generate_series(1,3) n;
insert into auth.identities select id,case when right(id::text,1)='2' then 'email' else 'google' end from auth.users;
insert into public.animals(id,status,listing_price,note,tags) values('T9','Sold',999,'fixture','["特選"]');
