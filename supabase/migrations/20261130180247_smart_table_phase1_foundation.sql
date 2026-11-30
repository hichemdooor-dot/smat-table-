create extension if not exists pgcrypto;

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  default_language text not null default 'fr' check (default_language in ('fr','en','ar')),
  timezone text not null default 'Africa/Algiers',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  display_name text not null,
  role text not null check (role in ('owner','admin','waiter','kitchen')),
  preferred_language text not null default 'fr' check (preferred_language in ('fr','en','ar')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_number text not null,
  qr_token uuid not null default gen_random_uuid() unique,
  capacity integer check (capacity is null or capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, table_number),
  unique (id, restaurant_id)
);

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid,
  name_fr text not null,
  name_en text not null,
  name_ar text not null,
  description_fr text,
  description_en text,
  description_ar text,
  price numeric(12,2) not null default 0 check (price >= 0),
  currency text not null default 'DZD',
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id)
    references public.menu_categories(id, restaurant_id) on delete set null
);

create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null,
  session_token_hash text not null unique,
  display_name text,
  language text not null default 'fr' check (language in ('fr','en','ar')),
  is_active boolean not null default true,
  expires_at timestamptz not null default (now() + interval '12 hours'),
  created_at timestamptz not null default now(),
  foreign key (table_id, restaurant_id)
    references public.dining_tables(id, restaurant_id) on delete cascade
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid not null,
  guest_session_id uuid references public.guest_sessions(id) on delete set null,
  order_number bigint generated always as identity,
  status text not null default 'new'
    check (status in ('new','preparing','partially_ready','ready','collected','cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ready_at timestamptz,
  collected_at timestamptz,
  foreign key (table_id, restaurant_id)
    references public.dining_tables(id, restaurant_id) on delete restrict,
  unique (id, restaurant_id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null,
  menu_item_id uuid,
  item_name_fr text not null,
  item_name_en text not null,
  item_name_ar text not null,
  quantity integer not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  status text not null default 'new'
    check (status in ('new','preparing','ready','collected','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ready_at timestamptz,
  collected_at timestamptz,
  foreign key (order_id, restaurant_id)
    references public.orders(id, restaurant_id) on delete cascade,
  foreign key (menu_item_id, restaurant_id)
    references public.menu_items(id, restaurant_id) on delete set null
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null,
  order_item_id uuid,
  guest_session_id uuid references public.guest_sessions(id) on delete set null,
  notification_type text not null check (notification_type in ('item_ready','order_ready','reminder')),
  title_fr text not null,
  title_en text not null,
  title_ar text not null,
  body_fr text not null,
  body_en text not null,
  body_ar text not null,
  delivery_status text not null default 'pending'
    check (delivery_status in ('pending','sent','failed','opened')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  foreign key (order_id, restaurant_id)
    references public.orders(id, restaurant_id) on delete cascade,
  foreign key (order_item_id)
    references public.order_items(id) on delete set null
);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null,
  order_item_id uuid,
  changed_by uuid references auth.users(id) on delete set null,
  old_status text,
  new_status text not null,
  created_at timestamptz not null default now(),
  foreign key (order_id, restaurant_id)
    references public.orders(id, restaurant_id) on delete cascade,
  foreign key (order_item_id)
    references public.order_items(id) on delete set null
);

create table public.device_subscriptions (
  id uuid primary key default gen_random_uuid(),
  guest_session_id uuid not null references public.guest_sessions(id) on delete cascade,
  endpoint text not null unique,
  p256dh_key text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index profiles_restaurant_role_idx on public.profiles(restaurant_id, role);
create index dining_tables_restaurant_active_idx on public.dining_tables(restaurant_id, is_active);
create index menu_items_restaurant_available_idx on public.menu_items(restaurant_id, is_available);
create index guest_sessions_table_active_idx on public.guest_sessions(table_id, is_active, expires_at);
create index orders_restaurant_status_created_idx on public.orders(restaurant_id, status, created_at desc);
create index orders_table_created_idx on public.orders(table_id, created_at desc);
create index order_items_order_status_idx on public.order_items(order_id, status);
create index notifications_session_created_idx on public.notifications(guest_session_id, created_at desc);
create index order_history_order_created_idx on public.order_status_history(order_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger restaurants_set_updated_at before update on public.restaurants
for each row execute function public.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger dining_tables_set_updated_at before update on public.dining_tables
for each row execute function public.set_updated_at();
create trigger menu_categories_set_updated_at before update on public.menu_categories
for each row execute function public.set_updated_at();
create trigger menu_items_set_updated_at before update on public.menu_items
for each row execute function public.set_updated_at();
create trigger orders_set_updated_at before update on public.orders
for each row execute function public.set_updated_at();
create trigger order_items_set_updated_at before update on public.order_items
for each row execute function public.set_updated_at();

alter table public.restaurants enable row level security;
alter table public.profiles enable row level security;
alter table public.dining_tables enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.guest_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.notifications enable row level security;
alter table public.order_status_history enable row level security;
alter table public.device_subscriptions enable row level security;

create policy "staff read own restaurant"
on public.restaurants for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = restaurants.id
    and p.is_active = true
));

create policy "staff read own profile"
on public.profiles for select to authenticated
using (user_id = (select auth.uid()));

create policy "staff read restaurant tables"
on public.dining_tables for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id
    and p.is_active = true
));

create policy "admins manage restaurant tables"
on public.dining_tables for all to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = dining_tables.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
));

create policy "staff read menu categories"
on public.menu_categories for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id
    and p.is_active = true
));

create policy "admins manage menu categories"
on public.menu_categories for all to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_categories.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
));

create policy "staff read menu items"
on public.menu_items for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id
    and p.is_active = true
));

create policy "admins manage menu items"
on public.menu_items for all to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = menu_items.restaurant_id
    and p.role in ('owner','admin')
    and p.is_active = true
));

create policy "staff read restaurant orders"
on public.orders for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = orders.restaurant_id
    and p.is_active = true
));

create policy "waiters create restaurant orders"
on public.orders for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.restaurant_id = orders.restaurant_id
      and p.role in ('owner','admin','waiter')
      and p.is_active = true
  )
);

create policy "staff update restaurant orders"
on public.orders for update to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = orders.restaurant_id
    and p.role in ('owner','admin','waiter','kitchen')
    and p.is_active = true
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = orders.restaurant_id
    and p.role in ('owner','admin','waiter','kitchen')
    and p.is_active = true
));

create policy "staff read order items"
on public.order_items for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = order_items.restaurant_id
    and p.is_active = true
));

create policy "waiters create order items"
on public.order_items for insert to authenticated
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = order_items.restaurant_id
    and p.role in ('owner','admin','waiter')
    and p.is_active = true
));

create policy "staff update order items"
on public.order_items for update to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = order_items.restaurant_id
    and p.role in ('owner','admin','waiter','kitchen')
    and p.is_active = true
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = order_items.restaurant_id
    and p.role in ('owner','admin','waiter','kitchen')
    and p.is_active = true
));

create policy "staff read restaurant notifications"
on public.notifications for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = notifications.restaurant_id
    and p.is_active = true
));

create policy "staff read order history"
on public.order_status_history for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.restaurant_id = order_status_history.restaurant_id
    and p.is_active = true
));

-- Guest session tokens and push endpoints are deliberately inaccessible to anon/authenticated clients.
-- Customer-facing access will be mediated by narrowly scoped Edge Functions in a later phase.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'order_items'
  ) then
    alter publication supabase_realtime add table public.order_items;
  end if;
end $$;
