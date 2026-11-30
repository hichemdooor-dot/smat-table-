-- SMART TABLE Phase 4: secure background Web Push dispatch.
-- pg_net queues asynchronous HTTP requests after the notification transaction commits.
create extension if not exists pg_net;

create or replace function public.smart_table_store_push_config(
  p_vapid_public_key text,
  p_vapid_private_key text,
  p_webhook_secret text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists(
    select 1 from vault.decrypted_secrets
    where name in ('smart_table_vapid_public','smart_table_vapid_private','smart_table_push_hook_secret')
  ) then raise exception 'SMART TABLE push keys are already initialized'; end if;
  if coalesce(length(p_vapid_public_key),0) < 80
     or coalesce(length(p_vapid_private_key),0) < 40
     or coalesce(length(p_webhook_secret),0) < 40 then
    raise exception 'Invalid push key material';
  end if;
  perform vault.create_secret(p_vapid_public_key,'smart_table_vapid_public','SMART TABLE VAPID public key');
  perform vault.create_secret(p_vapid_private_key,'smart_table_vapid_private','SMART TABLE VAPID private key');
  perform vault.create_secret(p_webhook_secret,'smart_table_push_hook_secret','SMART TABLE DB-to-edge push hook secret');
end;
$$;
revoke all on function public.smart_table_store_push_config(text,text,text) from public,anon,authenticated;
grant execute on function public.smart_table_store_push_config(text,text,text) to service_role;

create or replace function public.smart_table_get_push_config()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'vapid_public_key', max(ds.decrypted_secret) filter (where ds.name='smart_table_vapid_public'),
    'vapid_private_key', max(ds.decrypted_secret) filter (where ds.name='smart_table_vapid_private'),
    'webhook_secret', max(ds.decrypted_secret) filter (where ds.name='smart_table_push_hook_secret')
  )
  from vault.decrypted_secrets ds
  where ds.name in ('smart_table_vapid_public','smart_table_vapid_private','smart_table_push_hook_secret');
$$;
revoke all on function public.smart_table_get_push_config() from public,anon,authenticated;
grant execute on function public.smart_table_get_push_config() to service_role;

create or replace function app_private.dispatch_guest_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_hook_secret text;
begin
  if new.guest_session_id is null or new.delivery_status <> 'pending' then return new; end if;
  select ds.decrypted_secret into v_hook_secret
  from vault.decrypted_secrets ds where ds.name='smart_table_push_hook_secret' limit 1;
  if v_hook_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://shdupwsntbqgkbrwxrpu.supabase.co/functions/v1/push-dispatch',
    body := jsonb_build_object('notification_id',new.id),
    headers := jsonb_build_object('Content-Type','application/json','x-smart-table-hook',v_hook_secret),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;
revoke all on function app_private.dispatch_guest_push() from public,anon,authenticated;
drop trigger if exists dispatch_guest_push_after_notification on public.notifications;
create trigger dispatch_guest_push_after_notification
after insert on public.notifications
for each row execute function app_private.dispatch_guest_push();
