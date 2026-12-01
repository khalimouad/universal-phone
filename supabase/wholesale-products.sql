begin;
alter table public.bench_products drop constraint bench_products_category_check;
alter table public.bench_products add constraint bench_products_category_check check (category in ('Phones','Accessories','Displays','Batteries','Charging','Tools'));
insert into public.bench_products (sku,name,brand,model,category,price_cents,stock,description,featured_rank) values
  ('UM-IP15-128', 'Apple iPhone 15 · 128 GB', 'Apple', 'iPhone 15', 'Phones', 42900, 20, 'Unlocked 128 GB smartphone. Example wholesale listing.', -6),
  ('UM-S24-128', 'Samsung Galaxy S24 · 128 GB', 'Samsung', 'Galaxy S24', 'Phones', 39900, 15, 'Unlocked 128 GB smartphone. Example wholesale listing.', -5),
  ('UM-PX8-128', 'Google Pixel 8 · 128 GB', 'Google', 'Pixel 8', 'Phones', 31900, 12, 'Unlocked 128 GB smartphone. Example wholesale listing.', -4),
  ('UM-USBC-1M', 'USB-C to USB-C Cable · 1 m', 'Universal', 'USB-C devices', 'Accessories', 595, 100, 'One-meter charging and data cable.', -3),
  ('UM-PD20', '20 W USB-C Wall Charger', 'Universal', 'USB-C devices', 'Accessories', 995, 80, 'Compact USB-C Power Delivery wall charger.', -2),
  ('UM-IP15-CASE', 'Clear Case for iPhone 15', 'Apple', 'iPhone 15', 'Accessories', 695, 60, 'Clear case with raised edges around the screen and camera.', -1);
commit;
