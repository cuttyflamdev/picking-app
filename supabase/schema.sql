-- Order-picking backend: tables, functions and permissions.
-- Reference copy. The live database is the source of truth.
-- Already applied in Supabase: do not run it there again.

-- ---------- 1. Tables ----------
create table products (
  id bigint generated always as identity primary key,
  sku text not null unique,
  name text not null,
  image_url text  -- address of the picture; null means no picture
);

create table locations (
  id bigint generated always as identity primary key,
  code text not null unique
);

create table inventory (
  id bigint generated always as identity primary key,
  location_id bigint not null references locations(id),
  product_id bigint not null references products(id),
  qty integer not null check (qty >= 0),
  created_at timestamptz not null default now(),
  last_updated_at timestamptz not null default now(),
  constraint unique_product_per_location unique (location_id, product_id)
);

create table orders (
  id bigint generated always as identity primary key,
  order_number text not null unique,
  status text not null default 'processing'
    check (status in ('processing', 'picking', 'picked', 'cancelled', 'completed')),
  created_at timestamptz not null default now()
);

create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id),
  product_id bigint not null references products(id),
  req_qty integer not null check (req_qty > 0),
  picked_qty integer not null default 0 check (picked_qty >= 0),
  constraint unique_product_per_order unique (order_id, product_id),
  constraint picked_less_than_required check (picked_qty <= req_qty)
);

create table pick_events (
  id bigint generated always as identity primary key,
  order_item_id bigint not null references order_items(id),
  location_id bigint not null references locations(id),
  qty integer not null check (qty > 0),
  movement_type text not null check (movement_type in ('IN', 'OUT')),  -- only OUT is used
  scanned_by text not null,
  scanned_at timestamptz not null,          -- client time
  created_at timestamptz not null default now(),  -- server time
  idempotency_key uuid not null unique
);

create index idx_order_item_id on pick_events (order_item_id);

-- ---------- 2. Functions ----------
-- Saves one pick. Raises an error on failure, which undoes the whole pick.
create or replace function pick_one_event(
  p_order_item_id bigint,
  p_location_id bigint,
  p_qty integer,
  p_scanned_by text,
  p_scanned_at timestamptz,
  p_idempotency_key uuid
)
returns text
language plpgsql
as $$
declare
  v_order_id bigint;
  v_product_id bigint;
  v_status text;
begin
  insert into pick_events(order_item_id, location_id, qty, movement_type, scanned_by, scanned_at, idempotency_key)
  values (p_order_item_id, p_location_id, p_qty, 'OUT', p_scanned_by, p_scanned_at, p_idempotency_key)
  on conflict (idempotency_key) do nothing;

  if not found then
    return 'duplicate';
  end if;

  -- "for update" makes other saves for the same order wait until this one is
  -- finished, so the last save always sees every pick.
  select o.id, oi.product_id, o.status into v_order_id, v_product_id, v_status
  from order_items oi
  join orders o on o.id = oi.order_id
  where oi.id = p_order_item_id
  for update of o;

  if v_status not in ('processing', 'picking') then
    raise exception 'Order is %', v_status using errcode = 'IS002';
  end if;

  update inventory
  set qty = qty - p_qty, last_updated_at = now()
  where product_id = v_product_id and location_id = p_location_id and qty >= p_qty;

  if not found then
    raise exception 'Not enough stock' using errcode = 'IS001';
  end if;

  update order_items
  set picked_qty = picked_qty + p_qty
  where id = p_order_item_id;

  -- Is anything in this order still missing?
  if exists (
    select 1 from order_items
    where order_id = v_order_id and picked_qty < req_qty
  ) then
    update orders set status = 'picking' where id = v_order_id;
  else
    update orders set status = 'picked' where id = v_order_id;
  end if;

  return 'ok';
end;
$$;

-- Saves a list of picks. One bad pick does not undo the others.
-- Returns failures as [{ idempotency_key, reason, code }]; [] means all saved.
-- security definer and search_path are included here so that running
-- "create or replace" again does not remove them.
create or replace function flush_pick_events(p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event jsonb;
  v_failed jsonb := '[]'::jsonb;
begin
  for v_event in select * from jsonb_array_elements(p_events)
  loop
    begin
      perform pick_one_event(
        (v_event ->> 'order_item_id')::bigint,
        (v_event ->> 'location_id')::bigint,
        (v_event ->> 'qty')::integer,
        auth.uid()::text,  -- the signed-in user, not a value from the browser
        (v_event ->> 'scanned_at')::timestamptz,
        (v_event ->> 'idempotency_key')::uuid
      );
    exception when others then
      v_failed := v_failed || jsonb_build_object(
        'idempotency_key', v_event ->> 'idempotency_key',
        'reason', sqlerrm,
        'code', sqlstate
      );
    end;
  end loop;

  return v_failed;
end;
$$;

-- ---------- 3. Permissions ----------
-- Only signed-in users may save picks, and only through flush_pick_events.
revoke execute on function flush_pick_events(jsonb) from public, anon;
grant execute on function flush_pick_events(jsonb) to authenticated;

revoke execute on function
  pick_one_event(bigint, bigint, integer, text, timestamptz, uuid)
from public, anon, authenticated;

revoke all on table
  products, locations, inventory, orders, order_items, pick_events
from anon, authenticated;

-- RLS is on for every table. A table with no policy cannot be read by the app.
alter table products enable row level security;
alter table locations enable row level security;
alter table inventory enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table pick_events enable row level security;

-- Signed-in users can read these five tables, but not change them directly.
-- pick_events has no policy on purpose: the app does not need to read it.
grant select on table products, locations, inventory, orders, order_items
to authenticated;

create policy "Signed-in users can read products"
on products for select to authenticated using (true);

create policy "Signed-in users can read locations"
on locations for select to authenticated using (true);

create policy "Signed-in users can read inventory"
on inventory for select to authenticated using (true);

create policy "Signed-in users can read orders"
on orders for select to authenticated using (true);

create policy "Signed-in users can read order_items"
on order_items for select to authenticated using (true);
