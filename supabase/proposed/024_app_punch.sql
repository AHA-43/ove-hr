-- 024 · Punch from the employee app: phone biometrics (WebAuthn passkey, verified by the ove-hr worker)
--       + branch geofence + server time. Punches land in public.attendance like device punches.

create table if not exists public.branch_geo (
  owner_id  uuid not null default auth.uid(),
  branch    text not null,
  lat       double precision,
  lng       double precision,
  radius_m  int not null default 100 check (radius_m between 20 and 2000),
  app_punch boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, branch)
);
alter table public.branch_geo enable row level security;
revoke all on public.branch_geo from anon, authenticated;
grant select, insert, update, delete on public.branch_geo to authenticated;
drop policy if exists "hr_all_geo" on public.branch_geo;
create policy "hr_all_geo" on public.branch_geo for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

-- One phone (passkey) per employee. Public key only (SPKI, base64url); the private key never leaves the phone.
create table if not exists public.punch_keys (
  owner_id   uuid not null,
  emp_id     text not null,
  user_id    uuid not null,
  cred_id    text not null,
  public_key text not null,
  alg        int not null default -7,
  device     text not null default '',
  created_at timestamptz not null default now(),
  primary key (owner_id, emp_id)
);
alter table public.punch_keys enable row level security;
revoke all on public.punch_keys from anon, authenticated;
grant select, delete on public.punch_keys to authenticated;
drop policy if exists "hr_keys" on public.punch_keys;
create policy "hr_keys" on public.punch_keys for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "hr_keys_del" on public.punch_keys;
create policy "hr_keys_del" on public.punch_keys for delete to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

-- Audit of every app punch (accepted or refused), so HR can review / cancel.
create table if not exists public.app_punches (
  id        uuid primary key default gen_random_uuid(),
  owner_id  uuid not null,
  emp_id    text not null,
  at        timestamptz not null default now(),
  d         text,
  local_ts  text,
  lat       double precision,
  lng       double precision,
  accuracy  double precision,
  distance  double precision,
  ok        boolean not null,
  reason    text not null default '',
  cancelled boolean not null default false
);
create index if not exists app_punches_owner on public.app_punches (owner_id, at desc);
alter table public.app_punches enable row level security;
revoke all on public.app_punches from anon, authenticated;
grant select, update on public.app_punches to authenticated;
drop policy if exists "hr_app_punches" on public.app_punches;
create policy "hr_app_punches" on public.app_punches for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

-- Employee record for an auth user (same rules as my_employee(), but by user id, for the worker).
create or replace function public.emp_of_user(p_uid uuid)
returns table (owner_id uuid, emp_id text, branch text)
language sql stable security definer set search_path = public, auth as $$
  select e.owner_id, e.id, e.branch
  from auth.users u
  join public.employees e on (
        lower(trim(e.extra ->> 'email')) = lower(u.email)
     or (lower(u.email) like '%@phone.ove-hr.app' and (u.raw_app_meta_data ->> 'phone_login') = 'true'
         and public.phone_email(e.phone) = lower(u.email)))
  join public.hr_owners h on h.user_id = e.owner_id
  where u.id = p_uid and coalesce(e.status, 'active') <> 'inactive'
  order by e.id limit 1
$$;
revoke all on function public.emp_of_user(uuid) from public, anon, authenticated;

create or replace function public.punch_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_secret is not null and p_secret = (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1)
$$;
revoke all on function public.punch_secret_ok(text) from public, anon, authenticated;

-- What the worker needs for one user: employee, branch geofence, registered key.
create or replace function public.punch_ctx(p_secret text, p_uid uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me record; g record; k record;
begin
  if not public.punch_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  select * into me from public.emp_of_user(p_uid);
  if not found then return jsonb_build_object('ok', false, 'reason', 'NO_EMPLOYEE'); end if;
  select * into g from public.branch_geo where owner_id = me.owner_id and branch = me.branch;
  select * into k from public.punch_keys where owner_id = me.owner_id and emp_id = me.emp_id;
  return jsonb_build_object(
    'ok', true, 'emp', me.emp_id, 'branch', me.branch,
    'enabled', coalesce(g.app_punch, false), 'lat', g.lat, 'lng', g.lng, 'radius', coalesce(g.radius_m, 100),
    'cred_id', k.cred_id, 'public_key', k.public_key, 'key_user', k.user_id
  );
end $$;
revoke all on function public.punch_ctx(text, uuid) from public;
grant execute on function public.punch_ctx(text, uuid) to anon;

create or replace function public.punch_key_save(p_secret text, p_uid uuid, p_cred text, p_pub text, p_device text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare me record;
begin
  if not public.punch_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  select * into me from public.emp_of_user(p_uid);
  if not found then raise exception 'NO_EMPLOYEE'; end if;
  -- A phone is bound once; changing phones is done by HR (delete the key in the admin site).
  if exists (select 1 from public.punch_keys where owner_id = me.owner_id and emp_id = me.emp_id) then return false; end if;
  insert into public.punch_keys (owner_id, emp_id, user_id, cred_id, public_key, device)
  values (me.owner_id, me.emp_id, p_uid, left(p_cred, 512), left(p_pub, 2048), left(coalesce(p_device, ''), 120));
  return true;
end $$;
revoke all on function public.punch_key_save(text, uuid, text, text, text) from public;
grant execute on function public.punch_key_save(text, uuid, text, text, text) to anon;

-- Records one verified punch at server time (Riyadh), on the shift day it belongs to (overnight shifts → previous day).
create or replace function public.punch_record(p_secret text, p_uid uuid, p_ok boolean, p_reason text,
                                               p_lat double precision, p_lng double precision, p_acc double precision, p_dist double precision)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me record; v_now timestamp := now() at time zone 'Asia/Riyadh'; v_d date; v_ts text; s_in text; s_out text; s0 timestamp; e0 timestamp; dd date; best float := 1e18;
begin
  if not public.punch_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  select * into me from public.emp_of_user(p_uid);
  if not found then raise exception 'NO_EMPLOYEE'; end if;
  v_ts := to_char(v_now, 'YYYY-MM-DD"T"HH24:MI');
  if not p_ok then
    insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, reason)
    values (me.owner_id, me.emp_id, null, v_ts, p_lat, p_lng, p_acc, p_dist, false, left(coalesce(p_reason, ''), 80));
    return jsonb_build_object('ok', false);
  end if;
  -- Anti double-tap: one accepted punch per 2 minutes.
  if exists (select 1 from public.app_punches where owner_id = me.owner_id and emp_id = me.emp_id and ok and not cancelled and at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true, 'dup', true, 'ts', v_ts);
  end if;
  v_d := v_now::date;
  foreach dd in array array[v_now::date - 1, v_now::date] loop
    s_in := public.shift_start_on(me.owner_id, me.emp_id, dd);
    if s_in ~ '^\d{1,2}:\d{2}$' then
      select coalesce(nullif(r.cell ->> 'out', ''), e.shift_out) into s_out
      from public.employees e left join public.roster r on r.owner_id = e.owner_id and r.emp_id = e.id and r.d = dd::text
      where e.owner_id = me.owner_id and e.id = me.emp_id;
      if s_out ~ '^\d{1,2}:\d{2}$' then
        s0 := dd + s_in::time; e0 := dd + s_out::time; if e0 <= s0 then e0 := e0 + interval '1 day'; end if;
        if v_now between s0 - interval '3 hours' and e0 + interval '5 hours'
           and abs(extract(epoch from v_now - (s0 + (e0 - s0) / 2))) < best then
          best := abs(extract(epoch from v_now - (s0 + (e0 - s0) / 2))); v_d := dd;
        end if;
      end if;
    end if;
  end loop;
  insert into public.attendance (owner_id, emp_id, d, punches)
  values (me.owner_id, me.emp_id, v_d::text, array[v_ts])
  on conflict (owner_id, emp_id, d) do update
    set punches = case when v_ts = any(coalesce(public.attendance.punches, '{}')) then public.attendance.punches
                       else coalesce(public.attendance.punches, '{}') || v_ts end;
  insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok)
  values (me.owner_id, me.emp_id, v_d::text, v_ts, p_lat, p_lng, p_acc, p_dist, true);
  return jsonb_build_object('ok', true, 'ts', v_ts, 'd', v_d);
end $$;
revoke all on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision) from public;
grant execute on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision) to anon;

-- HR cancels a suspicious app punch: removed from attendance too.
create or replace function public.hr_cancel_app_punch(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  select * into p from public.app_punches where id = p_id and owner_id = auth.uid() and ok and not cancelled;
  if not found then return; end if;
  update public.app_punches set cancelled = true where id = p_id;
  update public.attendance set punches = array_remove(punches, p.local_ts)
  where owner_id = p.owner_id and emp_id = p.emp_id and d = p.d;
end $$;
revoke all on function public.hr_cancel_app_punch(uuid) from public, anon;
grant execute on function public.hr_cancel_app_punch(uuid) to authenticated;

-- Employee app: is app punching on for my branch, and is this account's phone registered?
create or replace function public.my_punch_status()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me record; g record; has_key boolean; last record;
begin
  select e.owner_id, e.id, e.branch into me from public.my_employee() m join public.employees e on e.owner_id = m.owner_id and e.id = m.emp_id;
  if not found then return jsonb_build_object('enabled', false); end if;
  select * into g from public.branch_geo where owner_id = me.owner_id and branch = me.branch;
  has_key := exists (select 1 from public.punch_keys where owner_id = me.owner_id and emp_id = me.id);
  select local_ts, d into last from public.app_punches where owner_id = me.owner_id and emp_id = me.id and ok and not cancelled order by at desc limit 1;
  return jsonb_build_object('enabled', coalesce(g.app_punch, false) and g.lat is not null, 'registered', has_key,
                            'branch', me.branch, 'radius', coalesce(g.radius_m, 100), 'last', last.local_ts);
end $$;
revoke all on function public.my_punch_status() from public, anon;
grant execute on function public.my_punch_status() to authenticated;
