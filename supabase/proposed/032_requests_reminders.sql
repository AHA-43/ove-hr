-- 032 · Owner alerts for every new request, manual punch requests ("I forgot to punch"),
--       clock-out reminder, and a 10:00 daily summary for the owner. All run in the 15-minute hook.

-- 1) Manual punch requests -------------------------------------------------------------------------
create table if not exists public.punch_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null,
  emp_id        text not null,
  user_id       uuid not null,
  d             date not null,
  t             text not null check (t ~ '^\d{2}:\d{2}$'),
  kind          text not null check (kind in ('in', 'out', 'break_start', 'break_end')),
  reason        text not null check (length(reason) between 3 and 300),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text not null default '',
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists punch_requests_owner on public.punch_requests (owner_id, status, created_at desc);
alter table public.punch_requests enable row level security;
revoke all on public.punch_requests from anon, authenticated;
grant select on public.punch_requests to authenticated;
drop policy if exists "hr_punch_req" on public.punch_requests;
create policy "hr_punch_req" on public.punch_requests for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "emp_own_punch_req" on public.punch_requests;
create policy "emp_own_punch_req" on public.punch_requests for select to authenticated
  using (exists (select 1 from public.my_employee() m where m.owner_id = punch_requests.owner_id and m.emp_id = punch_requests.emp_id));

-- The real timestamp of a requested punch: an out / break after midnight on an overnight shift belongs to the next day.
create or replace function public.punch_req_ts(p_owner uuid, p_emp text, p_d date, p_t text, p_kind text)
returns timestamp language plpgsql stable security definer set search_path = public as $$
declare s_in text;
begin
  s_in := public.shift_start_on(p_owner, p_emp, p_d);
  if p_kind <> 'in' and s_in ~ '^\d{1,2}:\d{2}$' and p_t::time < s_in::time then
    return (p_d + 1) + p_t::time;
  end if;
  return p_d + p_t::time;
end $$;
revoke all on function public.punch_req_ts(uuid, text, date, text, text) from public, anon, authenticated;

create or replace function public.request_punch(p_d date, p_t text, p_kind text, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me record; v_id uuid; v_today date := (now() at time zone 'Asia/Riyadh')::date; v_ts timestamp;
begin
  select * into me from public.my_employee();
  if not found then raise exception 'NOT_LINKED'; end if;
  if p_d is null or p_d > v_today or p_d < v_today - 7 then raise exception 'BAD_DATE'; end if;
  if coalesce(p_t, '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'BAD_DATE'; end if;
  if p_kind not in ('in', 'out', 'break_start', 'break_end') then raise exception 'BAD_RANGE'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'REASON'; end if;
  v_ts := public.punch_req_ts(me.owner_id, me.emp_id, p_d, p_t, p_kind);
  if v_ts > (now() at time zone 'Asia/Riyadh') then raise exception 'BAD_DATE'; end if;
  if (select count(*) from public.punch_requests where owner_id = me.owner_id and emp_id = me.emp_id and status = 'pending') >= 3 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  if exists (select 1 from public.punch_requests where owner_id = me.owner_id and emp_id = me.emp_id and status <> 'rejected'
             and d = p_d and t = p_t and kind = p_kind) then
    raise exception 'DUPLICATE';
  end if;
  insert into public.punch_requests (owner_id, emp_id, user_id, d, t, kind, reason)
  values (me.owner_id, me.emp_id, auth.uid(), p_d, p_t, p_kind, left(trim(p_reason), 300))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.request_punch(date, text, text, text) from public, anon;
grant execute on function public.request_punch(date, text, text, text) to authenticated;

create or replace function public.cancel_punch_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me record;
begin
  select * into me from public.my_employee();
  if not found then raise exception 'NOT_LINKED'; end if;
  delete from public.punch_requests where id = p_id and owner_id = me.owner_id and emp_id = me.emp_id and status = 'pending';
end $$;
revoke all on function public.cancel_punch_request(uuid) from public, anon;
grant execute on function public.cancel_punch_request(uuid) to authenticated;

-- HR decides. Approval writes the punch into attendance AND into app_punches (so the app's next action stays right).
create or replace function public.hr_decide_punch_request(p_id uuid, p_ok boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare r record; v_ts text;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  select * into r from public.punch_requests where id = p_id and owner_id = auth.uid() and status = 'pending' for update;
  if not found then return; end if;
  if p_ok then
    v_ts := to_char(public.punch_req_ts(r.owner_id, r.emp_id, r.d, r.t, r.kind), 'YYYY-MM-DD"T"HH24:MI');
    insert into public.attendance (owner_id, emp_id, d, punches)
    values (r.owner_id, r.emp_id, r.d::text, array[v_ts])
    on conflict (owner_id, emp_id, d) do update
      set punches = case when v_ts = any(coalesce(public.attendance.punches, '{}')) then public.attendance.punches
                         else coalesce(public.attendance.punches, '{}') || v_ts end;
    insert into public.app_punches (owner_id, emp_id, d, local_ts, ok, kind, reason, device)
    values (r.owner_id, r.emp_id, r.d::text, v_ts, true, r.kind, 'MANUAL', 'يدوي · معتمد من الإدارة');
  end if;
  update public.punch_requests set status = case when p_ok then 'approved' else 'rejected' end,
         decision_note = left(coalesce(p_note, ''), 300), decided_at = now() where id = p_id;
  insert into public.notifications (user_id, kind, title, body, ref)
  select uu.uid, case when p_ok then 'punch_req_approved' else 'punch_req_rejected' end,
         case when p_ok then 'تم اعتماد البصمة اليدوية' else 'رُفض طلب البصمة اليدوية' end,
         r.d::text || ' ' || r.t || case when coalesce(p_note, '') <> '' then ' · ' || left(p_note, 200) else '' end,
         p_id::text
  from public.emp_user_ids(r.owner_id, r.emp_id) as uu(uid);
end $$;
revoke all on function public.hr_decide_punch_request(uuid, boolean, text) from public, anon;
grant execute on function public.hr_decide_punch_request(uuid, boolean, text) to authenticated;

-- 2) Owner alert for every new request ------------------------------------------------------------
create or replace function public.notify_owner_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); v_emp text; v_name text; v_what text;
begin
  if coalesce(j ->> 'status', 'pending') <> 'pending' then return null; end if;
  v_emp := coalesce(j ->> 'emp_id', j ->> 'requester_emp');
  select name into v_name from public.employees where owner_id = new.owner_id and id = v_emp;
  v_what := case tg_table_name
    when 'leave_requests' then 'إجازة ' || coalesce(j ->> 'type', '') || ' · ' || (j ->> 'from_d') || ' إلى ' || (j ->> 'to_d')
    when 'advance_requests' then 'سلفة ' || (j ->> 'amount') || ' ريال · ' || (j ->> 'months') || ' شهر'
    when 'permission_requests' then 'استئذان · ' || (j ->> 'd') || ' · ' || coalesce(j ->> 'minutes', '') || ' د'
    when 'letter_requests' then 'طلب خطاب'
    when 'shift_swaps' then 'تبديل دوام · ' || (j ->> 'd')
    when 'punch_requests' then 'بصمة يدوية · ' || (j ->> 'd') || ' ' || (j ->> 't')
    else tg_table_name end;
  insert into public.notifications (user_id, kind, title, body, ref)
  values (new.owner_id, 'owner_req', 'طلب جديد · ' || coalesce(v_name, v_emp, ''), coalesce(v_what, ''), tg_table_name || ':' || (j ->> 'id'));
  return null;
exception when others then
  return null; -- an alert problem must never block the request itself
end $$;
revoke all on function public.notify_owner_request() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['leave_requests', 'advance_requests', 'permission_requests', 'letter_requests', 'shift_swaps', 'punch_requests'] loop
    execute format('drop trigger if exists owner_req_notify on public.%I', t);
    execute format('create trigger owner_req_notify after insert on public.%I for each row execute function public.notify_owner_request()', t);
  end loop;
end $$;

-- 3) Clock-out reminder: shift ended 15+ minutes ago, punched in from the app, no punch out ---------
create or replace function public.remind_clockout(p_now timestamp default (now() at time zone 'Asia/Riyadh'))
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'reminder_out', 'لا تنسَ بصمة الخروج', 'انتهى دوامك الساعة ' || to_char(w.e0, 'HH24:MI'), e.id || ' ' || w.d::text
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  join public.branch_geo g on g.owner_id = e.owner_id and g.branch = e.branch and g.app_punch
  cross join lateral public.punch_shift_day(e.owner_id, e.id, p_now) w
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive'
    and w.e0 is not null and p_now >= w.e0 + interval '15 minutes' and p_now <= w.e0 + interval '4 hours'
    and exists (select 1 from public.app_punches a where a.owner_id = e.owner_id and a.emp_id = e.id and a.ok and not a.cancelled and a.d = w.d::text and a.kind = 'in')
    and not exists (select 1 from public.app_punches a where a.owner_id = e.owner_id and a.emp_id = e.id and a.ok and not a.cancelled and a.d = w.d::text and a.kind = 'out')
    and not exists (select 1 from public.notifications x where x.user_id = uu.uid and x.kind = 'reminder_out' and x.ref = e.id || ' ' || w.d::text);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.remind_clockout(timestamp) from public, anon, authenticated;

-- 4) Owner daily summary at 10:00 (branches with app punching only: device punches arrive later) ---
create or replace function public.owner_daily(p_now timestamp default (now() at time zone 'Asia/Riyadh'))
returns int language plpgsql security definer set search_path = public as $$
declare o record; s record; n int := 0;
begin
  if p_now::time < time '10:00' then return 0; end if;
  for o in select h.user_id from public.hr_owners h loop
    if exists (select 1 from public.notifications x where x.user_id = o.user_id and x.kind = 'owner_daily' and x.ref = p_now::date::text) then continue; end if;
    with base as (
      select e.id, e.name, case when e.grace_minutes ~ '^\d+$' then e.grace_minutes::int else 0 end as grace,
             public.shift_start_on(e.owner_id, e.id, p_now::date) as t_in
      from public.employees e
      join public.branch_geo g on g.owner_id = e.owner_id and g.branch = e.branch and g.app_punch and g.lat is not null
      where e.owner_id = o.user_id and coalesce(e.status, 'active') <> 'inactive'
    ), sched as (
      select b.*, (select min(x) from public.attendance a, unnest(a.punches) x
                   where a.owner_id = o.user_id and a.emp_id = b.id and a.d = p_now::date::text) as first_p
      from base b where b.t_in ~ '^\d{1,2}:\d{2}$' and (p_now::date + b.t_in::time) <= p_now
    )
    select count(*) as total,
           count(*) filter (where first_p is not null) as punched,
           count(*) filter (where first_p is not null and replace(first_p, 'T', ' ')::timestamp > p_now::date + t_in::time + make_interval(mins => grace)) as late,
           count(*) filter (where first_p is null) as missing,
           string_agg(name, '، ') filter (where first_p is null) as missing_names
      into s from sched;
    if coalesce(s.total, 0) = 0 then continue; end if;
    insert into public.notifications (user_id, kind, title, body, ref)
    values (o.user_id, 'owner_daily', 'ملخص الحضور حتى الآن',
            'بصم ' || s.punched || ' · متأخر ' || s.late || ' · لم يبصم ' || s.missing
              || case when s.missing > 0 then ' (' || left(s.missing_names, 160) || ')' else '' end,
            p_now::date::text);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.owner_daily(timestamp) from public, anon, authenticated;

-- 5) The 15-minute hook runs all of it ---------------------------------------------------------------
create or replace function public.remind_shift_hook(p_secret text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  n := public.remind_shift() + public.remind_absent() + public.remind_clockout() + public.owner_daily();
  insert into public.system_heartbeat (id, beat_at) values (1, now()) on conflict (id) do update set beat_at = now();
  return n;
end $$;
revoke all on function public.remind_shift_hook(text) from public;
grant execute on function public.remind_shift_hook(text) to anon, authenticated;
