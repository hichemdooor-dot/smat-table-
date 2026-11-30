create or replace function app_private.sync_order_from_item_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table_id uuid;
  v_state text;
  v_all_ready boolean;
  v_all_collected boolean;
  v_any_ready boolean;
  v_any_preparing boolean;
  v_guest record;
begin
  if new.status is not distinct from old.status then return new; end if;

  insert into public.order_status_history(restaurant_id,order_id,order_item_id,changed_by,old_status,new_status)
  values(new.restaurant_id,new.order_id,new.id,auth.uid(),old.status,new.status);

  select o.table_id into v_table_id
  from public.orders o where o.id=new.order_id and o.restaurant_id=new.restaurant_id;

  if new.status='ready' then
    for v_guest in
      select gs.id from public.guest_sessions gs
      where gs.table_id=v_table_id and gs.restaurant_id=new.restaurant_id
        and gs.is_active=true and gs.expires_at>now()
    loop
      insert into public.notifications(
        restaurant_id,order_id,order_item_id,guest_session_id,notification_type,
        title_fr,title_en,title_ar,body_fr,body_en,body_ar,delivery_status
      )
      select new.restaurant_id,new.order_id,new.id,v_guest.id,'item_ready',
        'Article prêt','Item ready','الطبق جاهز',
        'Votre article « '||new.item_name_fr||' » est prêt.',
        'Your item “'||new.item_name_en||'” is ready.',
        'الطبق « '||new.item_name_ar||' » جاهز.','pending'
      where not exists(
        select 1 from public.notifications n
        where n.order_item_id=new.id and n.guest_session_id=v_guest.id
          and n.notification_type='item_ready'
      );
    end loop;
  end if;

  select bool_and(oi.status='collected'),
         bool_and(oi.status in ('ready','collected')),
         bool_or(oi.status in ('ready','collected')),
         bool_or(oi.status='preparing')
  into v_all_collected,v_all_ready,v_any_ready,v_any_preparing
  from public.order_items oi where oi.order_id=new.order_id and oi.restaurant_id=new.restaurant_id;

  v_state:=case
    when v_all_collected then 'collected'
    when v_all_ready then 'ready'
    when v_any_ready then 'partially_ready'
    when v_any_preparing then 'preparing'
    else 'new'
  end;

  update public.orders
  set status=v_state,
      ready_at=case when v_state='ready' then coalesce(ready_at,now()) else null end,
      collected_at=case when v_state='collected' then coalesce(collected_at,now()) else null end,
      updated_at=now()
  where id=new.order_id and restaurant_id=new.restaurant_id;

  if v_all_ready then
    for v_guest in
      select gs.id from public.guest_sessions gs
      where gs.table_id=v_table_id and gs.restaurant_id=new.restaurant_id
        and gs.is_active=true and gs.expires_at>now()
    loop
      insert into public.notifications(
        restaurant_id,order_id,guest_session_id,notification_type,
        title_fr,title_en,title_ar,body_fr,body_en,body_ar,delivery_status
      )
      select new.restaurant_id,new.order_id,v_guest.id,'order_ready',
        'Commande prête','Order ready','الطلب جاهز',
        'Votre commande est entièrement prête à être récupérée.',
        'Your full order is ready for collection.',
        'طلبك جاهز بالكامل للاستلام.','pending'
      where not exists(
        select 1 from public.notifications n
        where n.order_id=new.order_id and n.guest_session_id=v_guest.id
          and n.notification_type='order_ready'
      );
    end loop;
  end if;

  return new;
end;
$$;
revoke all on function app_private.sync_order_from_item_status() from public,anon,authenticated;
