-- 013 · Web Push for the browser / home-screen app
-- Every row inserted into public.notifications is forwarded (pg_net, async) to the ove-hr worker,
-- which encrypts it per subscriber and sends it to the push service (worker/index.ts).
-- The worker authenticates the call with a shared secret kept in Supabase Vault ('push_hook_secret').

create extension if not exists pg_net;

create table if not exists public.web_push_subs (
  endpoint   text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null check (length(p256dh) <= 200),
  auth       text not null check (length(auth) <= 100),
  lang       text not null default 'ar' check (lang in ('ar', 'en', 'bn', 'ne')),
  ua         text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists web_push_subs_user_idx on public.web_push_subs (user_id);
alter table public.web_push_subs enable row level security;
revoke all on public.web_push_subs from anon, authenticated;
-- No policies on purpose: only the security-definer functions below read or write it.

create or replace function public.save_web_push(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'ar', p_ua text default '')
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(length(p_p256dh), 0) not between 20 and 200 or coalesce(length(p_auth), 0) not between 8 and 100 then
    raise exception 'BAD_SUBSCRIPTION';
  end if;
  -- The browser now belongs to whoever is signed in, so the endpoint moves to this user.
  insert into public.web_push_subs (endpoint, user_id, p256dh, auth, lang, ua)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth,
          case when p_lang in ('ar', 'en', 'bn', 'ne') then p_lang else 'ar' end, left(coalesce(p_ua, ''), 200))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        lang = excluded.lang, ua = excluded.ua, updated_at = now();
  -- At most 5 devices per person.
  delete from public.web_push_subs
  where user_id = auth.uid()
    and endpoint in (select endpoint from public.web_push_subs where user_id = auth.uid() order by updated_at desc offset 5);
end $$;

create or replace function public.delete_web_push(p_endpoint text)
returns void
language sql security definer set search_path = public as $$
  delete from public.web_push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Called by the worker (anon key) when a push service reports a subscription as gone (404/410).
create or replace function public.push_sub_gone(p_endpoint text, p_secret text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    return;
  end if;
  delete from public.web_push_subs where endpoint = p_endpoint;
end $$;

-- "Send me a test" from the profile screen (one per minute). Stored as already read.
create or replace function public.send_test_push()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if exists (select 1 from public.notifications
             where user_id = auth.uid() and kind = 'test' and created_at > now() - interval '1 minute') then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.notifications (user_id, kind, title, body, read_at)
  values (auth.uid(), 'test', 'إشعار تجريبي', 'الإشعارات تعمل على جهازك', now());
end $$;

create or replace function public.push_on_notification()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_subs jsonb;
  v_secret text;
  v_badge int;
begin
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'lang', s.lang))
    into v_subs
  from public.web_push_subs s where s.user_id = new.user_id;
  if v_subs is null then return null; end if;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1;
  if v_secret is null then return null; end if;

  select count(*) into v_badge from public.notifications where user_id = new.user_id and read_at is null;

  perform net.http_post(
    url := 'https://ove-hr.alhssn1422.workers.dev/api/push',
    body := jsonb_build_object(
      'subs', v_subs,
      'n', jsonb_build_object('id', new.id, 'kind', new.kind, 'title', new.title, 'body', new.body),
      'badge', v_badge),
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000);
  return null;
exception when others then
  return null; -- a push problem must never block the notification itself
end $$;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.push_on_notification();

revoke all on function public.save_web_push(text, text, text, text, text) from public, anon;
revoke all on function public.delete_web_push(text) from public, anon;
revoke all on function public.send_test_push() from public, anon;
revoke all on function public.push_on_notification() from public, anon, authenticated;
revoke all on function public.push_sub_gone(text, text) from public;
grant execute on function public.save_web_push(text, text, text, text, text) to authenticated;
grant execute on function public.delete_web_push(text) to authenticated;
grant execute on function public.send_test_push() to authenticated;
grant execute on function public.push_sub_gone(text, text) to anon, authenticated;

-- Run once, outside this file, with the real value (never commit it):
--   select vault.create_secret('<hex secret>', 'push_hook_secret', 'Shared secret for the ove-hr push worker');
