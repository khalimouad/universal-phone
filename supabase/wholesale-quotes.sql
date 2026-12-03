begin;

create table public.wholesale_quotes (
  id uuid primary key,
  customer_id uuid not null references auth.users(id) on delete cascade,
  customer_email text not null,
  business_name text not null,
  notes text not null default '',
  items jsonb not null,
  status text not null default 'Requested' check (status in ('Requested', 'Quoted', 'Closed')),
  created_at timestamptz not null default now()
);

create index wholesale_quotes_customer_history
  on public.wholesale_quotes (customer_id, created_at desc);

alter table public.wholesale_quotes enable row level security;
revoke all on public.wholesale_quotes from anon, authenticated;
grant select on public.wholesale_quotes to authenticated;
create policy "Customers read their own quotes" on public.wholesale_quotes
  for select to authenticated using ((select auth.uid()) = customer_id);

create function public.request_wholesale_quote(
  request_id uuid, business text, notes text, requested_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer uuid := auth.uid();
  email text := auth.jwt() ->> 'email';
  snapshot jsonb;
  saved_id uuid;
begin
  if customer is null or email is null then
    raise exception 'Sign in with an email account to request a quote.' using errcode = '42501';
  end if;

  if request_id is null or coalesce(char_length(btrim(business)), 0) not between 1 and 120
    or char_length(coalesce(notes, '')) > 1000
    or jsonb_typeof(requested_items) is distinct from 'array' then
    raise exception 'Enter a business name and valid cart items.' using errcode = '22023';
  end if;

  select q.id into saved_id from public.wholesale_quotes q
    where q.id = request_id and q.customer_id = customer;
  if found then return saved_id; end if;

  if jsonb_array_length(requested_items) not between 1 and 100 or exists (
    select 1 from jsonb_array_elements(requested_items) as line(item)
    where jsonb_typeof(item -> 'sku') is distinct from 'string'
      or jsonb_typeof(item -> 'quantity') is distinct from 'number'
      or coalesce(item ->> 'quantity', '') !~ '^[1-9][0-9]{0,8}$'
  ) then
    raise exception 'Enter valid quantities for up to 100 distinct products.' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object(
    'sku', product.sku, 'name', product.name, 'quantity', line.quantity
  ) order by product.sku) into snapshot
  from (
    select item ->> 'sku' as sku, max((item ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(requested_items) as entries(item)
    group by item ->> 'sku'
    having count(*) = 1
  ) line
  join public.bench_products product on product.sku = line.sku and product.active
  where line.quantity <= product.stock;

  if coalesce(jsonb_array_length(snapshot), 0) <> jsonb_array_length(requested_items) then
    raise exception 'Some quantities or products are unavailable. Review your cart and try again.' using errcode = '22023';
  end if;

  insert into public.wholesale_quotes (id, customer_id, customer_email, business_name, notes, items)
    values (request_id, customer, email, btrim(business), coalesce(notes, ''), snapshot)
    on conflict (id) do nothing returning id into saved_id;
  if saved_id is null then
    select q.id into saved_id from public.wholesale_quotes q
      where q.id = request_id and q.customer_id = customer;
  end if;
  if saved_id is null then
    raise exception 'Unable to accept this request reference.' using errcode = '22023';
  end if;
  return saved_id;
end;
$$;

revoke all on function public.request_wholesale_quote(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.request_wholesale_quote(uuid, text, text, jsonb) to authenticated;

commit;
