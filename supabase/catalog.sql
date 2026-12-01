begin;
create table public.bench_products (
  sku text primary key,
  name text not null,
  brand text not null,
  model text not null,
  category text not null check (category in ('Displays', 'Batteries', 'Charging', 'Tools')),
  price_cents integer not null check (price_cents >= 0),
  stock integer not null check (stock >= 0),
  description text not null,
  featured_rank integer not null default 100,
  active boolean not null default true
);
alter table public.bench_products enable row level security;
revoke all on public.bench_products from anon, authenticated;
grant select on public.bench_products to anon, authenticated;
create policy "Anyone can read active parts" on public.bench_products
  for select to anon, authenticated using (active);
insert into public.bench_products (sku, name, brand, model, category, price_cents, stock, description, featured_rank)
values
  ('IP15-OLED', 'Soft OLED Screen for iPhone 15', 'Apple', 'iPhone 15', 'Displays', 7495, 18, '6.1-inch replacement display and touch digitizer assembly.', 1),
  ('IP13-BAT', 'Replacement Battery for iPhone 13', 'Apple', 'iPhone 13', 'Batteries', 2295, 29, 'Replacement battery with adhesive strips for installation.', 2),
  ('SG-S24-DSP', 'Display Assembly for Galaxy S24', 'Samsung', 'Galaxy S24', 'Displays', 8995, 11, 'Replacement screen assembly for the Galaxy S24.', 3),
  ('PX8-USBC', 'USB-C Charging Board for Pixel 8', 'Google', 'Pixel 8', 'Charging', 1895, 16, 'Replacement USB-C port board for a compatible Pixel 8.', 4),
  ('TOOL-DRIVER', 'Precision Screwdriver Set', 'Universal', 'Universal', 'Tools', 2495, 33, 'Precision driver and interchangeable bits for common device fasteners.', 5),
  ('IP14-OLED', 'Soft OLED Screen for iPhone 14', 'Apple', 'iPhone 14', 'Displays', 6495, 12, 'Replacement OLED and touch digitizer assembly.', 6),
  ('SG-S23-BAT', 'Replacement Battery for Galaxy S23', 'Samsung', 'Galaxy S23', 'Batteries', 2595, 17, 'Replacement battery for the Galaxy S23.', 7),
  ('PX8-DSP', 'OLED Screen for Pixel 8', 'Google', 'Pixel 8', 'Displays', 7995, 8, 'Replacement display assembly for the Pixel 8.', 8);
commit;
