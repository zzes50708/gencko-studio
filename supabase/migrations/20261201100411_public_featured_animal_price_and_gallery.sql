create or replace view public.site_public_animals with (security_barrier = true) as
select id, source, species, morph, genes, gender_type, gender_value, birthday,
 case when status = 'ForSale' and to_jsonb(tags) ? '特選' then null else listing_price end as listing_price,
 status, is_breeder, is_hot, image_url, note, created_at, tags, photo_updated_at,
 to_jsonb(images) as images
from public.animals where status in ('ForSale','Sold','SelfKeep','Auction');
