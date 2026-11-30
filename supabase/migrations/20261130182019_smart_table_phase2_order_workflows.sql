create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create index if not exists orders_restaurant_status_created_idx
  on public.orders (restaurant_id, status, created_at desc);
create index if not exists orders_table_created_idx
  on public.orders (table_id, created_at desc);
create index if not exists order_items_order_status_idx
  on public.order_items (order_id, status);
create index if not exists notifications_guest_created_idx
  on public.notifications (guest_session_id, created_at desc);
create index if not exists menu_items_available_category_idx
  on public.menu_items (restaurant_id, is_available, category_id, sort_order);

create or replace function public.create_staff_order(
  p_table_id uuid,
  p_items jsonb,
  p_notes text default null
)
returns table(order_id uuid, order_number bigint)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_restaurant_id uuid;
  v_order_id uuid;
  v_order_number bigint;
  v_item jsonb;
  v_menu record;
  v_qty integer;
  v_guest_session_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 40 then
    raise exception 'Order must contain between 1 and 40 items';
  end if;

  select p.restaurant_id into v_restaurant_id
  from public.profiles p
  where p.user_id = v_uid and p.is_active = true
    and p.role in ('owner','admin','waiter');

  if v_restaurant_id is null then raise exception 'Not authorized to create orders'; end if;

  if not exists (
    select 1 from public.dining_tables t
    where t.id = p_table_id and t.restaurant_id = v_restaurant_id and t.is_active = true
  ) then raise exception 'Invalid or inactive table'; end if;

  select gs.id into v_guest_session_id
  from public.guest_sessions gs
  where gs.table_id = p_table_id and gs.restaurant_id = v_restaurant_id
    and gs.is_active = true and gs.expires_at > now()
  order by gs.created_at desc limit 1;

  insert into public.orders(restaurant_id, table_id, guest_session_id, created_by, status, notes)
  values (v_restaurant_id, p_table_id, v_guest_session_id, v_uid, 'new', nullif(trim(p_notes), ''))
  returning id, orders.order_number into v_order_id, v_order_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if nullif(v_item->>'item_id','') is null then raise exception 'Each item requires item_id'; end if;
    v_qty := coalesce((v_item->>'quantity')::integer, 1);
    if v_qty < 1 or v_qty > 50 then raise exception 'Item quantity must be between 1 and 50'; end if;

    select mi.id, mi.name_fr, mi.name_en, mi.name_ar, mi.price
    into v_menu
    from public.menu_items mi
    where mi.id = (v_item->>'item_id')::uuid
      and mi.restaurant_id = v_restaurant_id and mi.is_available = true;

    if not found then raise exception 'One or more menu items are unavailable'; end if;

    insert into public.order_items(
      restaurant_id, order_id, menu_item_id,
      item_name_fr, item_name_en, item_name_ar,
      quantity, unit_price, status
    ) values (
      v_restaurant_id, v_order_id, v_menu.id,
      v_menu.name_fr, coalesce(v_menu.name_en,v_menu.name_fr), coalesce(v_menu.name_ar,v_menu.name_fr),
      v_qty, v_menu.price, 'new'
    );
  end loop;

  return query select v_order_id, v_order_number;
end;
$$;

revoke all on function public.create_staff_order(uuid,jsonb,text) from public, anon;
grant execute on function public.create_staff_order(uuid,jsonb,text) to authenticated;

create or replace function public.create_guest_order(
  p_restaurant_id uuid,
  p_table_id uuid,
  p_guest_session_id uuid,
  p_items jsonb,
  p_notes text default null
)
returns table(order_id uuid, order_number bigint)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_order_number bigint;
  v_item jsonb;
  v_menu record;
  v_qty integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 40 then
    raise exception 'Order must contain between 1 and 40 items';
  end if;
  if not exists (
    select 1 from public.guest_sessions gs
    join public.dining_tables dt on dt.id=gs.table_id and dt.restaurant_id=gs.restaurant_id
    join public.restaurants r on r.id=gs.restaurant_id
    where gs.id=p_guest_session_id and gs.restaurant_id=p_restaurant_id and gs.table_id=p_table_id
      and gs.is_active=true and gs.expires_at > now() and dt.is_active=true and r.is_active=true
  ) then raise exception 'Guest session expired or invalid'; end if;

  insert into public.orders(restaurant_id, table_id, guest_session_id, status, notes)
  values (p_restaurant_id, p_table_id, p_guest_session_id, 'new', nullif(trim(p_notes), ''))
  returning id, orders.order_number into v_order_id, v_order_number;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if nullif(v_item->>'item_id','') is null then raise exception 'Each item requires item_id'; end if;
    v_qty := coalesce((v_item->>'quantity')::integer, 1);
    if v_qty < 1 or v_qty > 50 then raise exception 'Item quantity must be between 1 and 50'; end if;

    select mi.id, mi.name_fr, mi.name_en, mi.name_ar, mi.price
    into v_menu
    from public.menu_items mi
    where mi.id = (v_item->>'item_id')::uuid
      and mi.restaurant_id = p_restaurant_id and mi.is_available = true;

    if not found then raise exception 'One or more menu items are unavailable'; end if;

    insert into public.order_items(
      restaurant_id, order_id, menu_item_id,
      item_name_fr, item_name_en, item_name_ar,
      quantity, unit_price, status
    ) values (
      p_restaurant_id, v_order_id, v_menu.id,
      v_menu.name_fr, coalesce(v_menu.name_en,v_menu.name_fr), coalesce(v_menu.name_ar,v_menu.name_fr),
      v_qty, v_menu.price, 'new'
    );
  end loop;

  return query select v_order_id, v_order_number;
end;
$$;

revoke all on function public.create_guest_order(uuid,uuid,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.create_guest_order(uuid,uuid,uuid,jsonb,text) to service_role;

create or replace function app_private.audit_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.order_status_history(restaurant_id,order_id,changed_by,old_status,new_status)
    values (new.restaurant_id,new.id,auth.uid(),old.status,new.status);
  end if;
  return new;
end;
$$;
revoke all on function app_private.audit_order_status() from public, anon, authenticated;
drop trigger if exists audit_order_status_change on public.orders;
create trigger audit_order_status_change
after update of status on public.orders
for each row execute function app_private.audit_order_status();

create or replace function app_private.sync_order_from_item_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session uuid;
  v_order_status text;
  v_all_ready boolean;
  v_all_collected boolean;
  v_any_ready boolean;
  v_any_preparing boolean;
begin
  if new.status is not distinct from old.status then return new; end if;

  insert into public.order_status_history(restaurant_id,order_id,order_item_id,changed_by,old_status,new_status)
  values (new.restaurant_id,new.order_id,new.id,auth.uid(),old.status,new.status);

  select o.guest_session_id into v_session
  from public.orders o where o.id=new.order_id and o.restaurant_id=new.restaurant_id;

  if new.status='ready' and v_session is not null then
    insert into public.notifications(
      restaurant_id,order_id,order_item_id,guest_session_id,notification_type,
      title_fr,title_en,title_ar,body_fr,body_en,body_ar,delivery_status
    ) values (
      new.restaurant_id,new.order_id,new.id,v_session,'item_ready',
      'Article prêt','Item ready','الطبق جاهز',
      'Votre article « '||new.item_name_fr||' » est prêt.','Your item “'||new.item_name_en||'” is ready.','الطبق « '||new.item_name_ar||' » جاهز.',
      'pending'
    );
  end if;

  select bool_and(oi.status='collected'),
         bool_and(oi.status in ('ready','collected')),
         bool_or(oi.status in ('ready','collected')),
         bool_or(oi.status='preparing')
  into v_all_collected,v_all_ready,v_any_ready,v_any_preparing
  from public.order_items oi where oi.order_id=new.order_id and oi.restaurant_id=new.restaurant_id;

  v_order_status := case
    when v_all_collected then 'collected'
    when v_all_ready then 'ready'
    when v_any_ready then 'partially_ready'
    when v_any_preparing then 'preparing'
    else 'new'
  end;

  update public.orders
  set status=v_order_status,
      ready_at=case when v_order_status='ready' then coalesce(ready_at,now()) else null end,
      collected_at=case when v_order_status='collected' then coalesce(collected_at,now()) else null end,
      updated_at=now()
  where id=new.order_id and restaurant_id=new.restaurant_id;

  if v_all_ready and v_session is not null and not exists (
    select 1 from public.notifications n
    where n.order_id=new.order_id and n.notification_type='order_ready'
  ) then
    insert into public.notifications(
      restaurant_id,order_id,guest_session_id,notification_type,
      title_fr,title_en,title_ar,body_fr,body_en,body_ar,delivery_status
    ) values (
      new.restaurant_id,new.order_id,v_session,'order_ready',
      'Commande prête','Order ready','الطلب جاهز',
      'Votre commande est entièrement prête à être récupérée.','Your full order is ready for collection.','طلبك جاهز بالكامل للاستلام.',
      'pending'
    );
  end if;

  return new;
end;
$$;
revoke all on function app_private.sync_order_from_item_status() from public, anon, authenticated;
drop trigger if exists sync_order_after_item_status on public.order_items;
create trigger sync_order_after_item_status
after update of status on public.order_items
for each row execute function app_private.sync_order_from_item_status();
