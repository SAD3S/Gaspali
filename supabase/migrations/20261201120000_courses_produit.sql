-- Gaspalli — article de courses lié à un produit précis (pour son prix).
alter table public.shopping_items add column if not exists product_id uuid;
