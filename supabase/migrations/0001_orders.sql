-- SS Accessories — Supabase schema: order history + retailer data.
-- Run this in the Supabase SQL editor (one project per shop).
-- The website + the Android admin app both read/write these tables.
--
-- Access model (Row Level Security):
--   * Anonymous (anon) users place orders through the website. They can
--     EXECUTE the place_order / get_my_orders RPCs below, but they can NOT
--     SELECT the tables directly — so nobody can list all orders.
--   * The owner signs in with Supabase Auth (email + password). Authenticated
--     users can SELECT orders/retailers/order_items and UPDATE order status.
--     Create the owner account in Supabase Dashboard → Authentication → Users
--     (the Android app and the web /admin page use the same login).
--   * place_order is SECURITY DEFINER so it can upsert the retailer and
--     insert order + items atomically with one call from the anon key.
--     It always uses a fixed search_path to avoid search-path hijacking.
--
-- Tables ---------------------------------------------------------------------

create table if not exists public.retailers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp_number text not null,
  shop_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  retailer_id uuid not null references public.retailers (id),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'cancelled')),
  total_amount numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  product_name text not null,
  price numeric,
  qty int not null check (qty > 0)
);

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_retailer on public.orders (retailer_id);
create index if not exists idx_order_items_order on public.order_items (order_id);
create index if not exists idx_retailers_phone on public.retailers (whatsapp_number);

-- RLS ------------------------------------------------------------------------

alter table public.retailers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Authenticated (owner) can read everything and update order status.
create policy "owner reads retailers"
  on public.retailers for select to authenticated using (true);
create policy "owner reads orders"
  on public.orders for select to authenticated using (true);
create policy "owner updates orders"
  on public.orders for update to authenticated using (true);
create policy "owner reads order items"
  on public.order_items for select to authenticated using (true);

-- Nobody writes the tables directly from the anon key: all order placement
-- goes through the place_order RPC below (SECURITY DEFINER).

-- place_order RPC ------------------------------------------------------------
-- p_items is a JSON array: [{"product_name": "...", "price": 2499, "qty": 2}]
-- price may be null (price-on-request items). Returns the new order id.

create or replace function public.place_order(
  p_name text,
  p_phone text,
  p_shop_name text,
  p_items jsonb,
  p_total numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_retailer_id uuid;
  v_order_id uuid;
  v_item jsonb;
begin
  if p_name is null or btrim(p_name) = '' then
    raise exception 'retailer name is required';
  end if;
  if p_phone is null or p_phone !~ '^91[6-9][0-9]{9}$' then
    raise exception 'phone must be E.164 without + (91XXXXXXXXXX)';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'order must contain at least one item';
  end if;

  -- Reuse the retailer's latest row when the number is already known.
  select id into v_retailer_id
  from public.retailers
  where whatsapp_number = p_phone
  order by created_at desc
  limit 1;

  if v_retailer_id is null then
    insert into public.retailers (name, whatsapp_number, shop_name)
    values (btrim(p_name), p_phone, nullif(btrim(coalesce(p_shop_name, '')), ''))
    returning id into v_retailer_id;
  end if;

  insert into public.orders (retailer_id, total_amount)
  values (v_retailer_id, coalesce(p_total, 0))
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (order_id, product_name, price, qty)
    values (
      v_order_id,
      v_item ->> 'product_name',
      nullif(v_item ->> 'price', '')::numeric,
      greatest(1, coalesce((v_item ->> 'qty')::int, 1))
    );
  end loop;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(text, text, text, jsonb, numeric) from public;
grant execute on function public.place_order(text, text, text, jsonb, numeric) to anon, authenticated;

-- get_my_orders RPC ----------------------------------------------------------
-- Returns one retailer's orders (with items) for their own WhatsApp number.
-- The phone number itself is the lookup key, like the Quicksell model.

create or replace function public.get_my_orders(p_phone text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'status', o.status,
      'total_amount', o.total_amount,
      'created_at', o.created_at,
      'items', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'product_name', i.product_name,
            'price', i.price,
            'qty', i.qty
          ) order by i.id
        )
        from public.order_items i
        where i.order_id = o.id
      ), '[]'::jsonb)
    ) order by o.created_at desc
  ), '[]'::jsonb)
  from public.orders o
  join public.retailers r on r.id = o.retailer_id
  where r.whatsapp_number = p_phone;
$$;

revoke all on function public.get_my_orders(text) from public;
grant execute on function public.get_my_orders(text) to anon, authenticated;
