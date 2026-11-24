-- 025 · App punches get a kind: in / out / break_start / break_end.
-- The kind follows the day's state: first punch = in (or out when it is after the middle of the shift, like the engine),
-- then out; a break is entered with the small "break" button and ended with the main button.
-- attendance.punches stays a plain list of times: the attendance engine already reads 2 middle punches as a break.

alter table public.app_punches add column if not exists kind text check (kind in ('in', 'out', 'break_start', 'break_end'));

-- The shift day "now" belongs to (an overnight shift started yesterday still belongs to yesterday) and its window.
create or replace function public.punch_shift_day(p_owner uuid, p_emp text, p_now timestamp)
returns table (d date, s0 timestamp, e0 timestamp)
language plpgsql stable security definer set search_path = public as $$
declare dd date; s_in text; s_out text; a timestamp; b timestamp; best float := 1e18; dist float;
begin
  d := p_now::date; s0 := null; e0 := null;
  foreach dd in array array[p_now::date - 1, p_now::date] loop
    s_in := public.shift_start_on(p_owner, p_emp, dd);
    if s_in ~ '^\d{1,2}:\d{2}$' then
      select coalesce(nullif(r.cell ->> 'out', ''), e.shift_out) into s_out
      from public.employees e left join public.roster r on r.owner_id = e.owner_id and r.emp_id = e.id and r.d = dd::text
      where e.owner_id = p_owner and e.id = p_emp;
      if s_out ~ '^\d{1,2}:\d{2}$' then
        a := dd + s_in::time; b := dd + s_out::time;
        if b <= a then b := b + interval '1 day'; end if;
        if p_now between a - interval '3 hours' and b + interval '5 hours' then
          dist := abs(extract(epoch from p_now - (a + (b - a) / 2)));
          if dist < best then best := dist; d := dd; s0 := a; e0 := b; end if;
        end if;
      end if;
    end if;
  end loop;
  return next;
end $$;
revoke all on function public.punch_shift_day(uuid, text, timestamp) from public, anon, authenticated;

-- What the app shows: next action, whether a break can be started, the day's punches.
create or replace function public.punch_today_state(p_owner uuid, p_emp text, p_now timestamp default (now() at time zone 'Asia/Riyadh'))
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w record; ps jsonb; h_in boolean; h_out boolean; h_bs boolean; h_be boolean; nxt text; bs_ts text;
begin
  select * into w from public.punch_shift_day(p_owner, p_emp, p_now);
  select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'ts', a.local_ts) order by a.local_ts), '[]'::jsonb) into ps
  from public.app_punches a
  where a.owner_id = p_owner and a.emp_id = p_emp and a.ok and not a.cancelled and a.d = w.d::text and a.kind is not null;
  h_in  := exists (select 1 from jsonb_array_elements(ps) x where x ->> 'kind' = 'in');
  h_out := exists (select 1 from jsonb_array_elements(ps) x where x ->> 'kind' = 'out');
  h_bs  := exists (select 1 from jsonb_array_elements(ps) x where x ->> 'kind' = 'break_start');
  h_be  := exists (select 1 from jsonb_array_elements(ps) x where x ->> 'kind' = 'break_end');
  if h_out then nxt := 'done';
  elsif h_bs and not h_be then nxt := 'break_end';
  elsif h_in then nxt := 'out';
  elsif w.s0 is not null and p_now > w.s0 + (w.e0 - w.s0) / 2 then nxt := 'out';
  else nxt := 'in';
  end if;
  select x ->> 'ts' into bs_ts from jsonb_array_elements(ps) x where x ->> 'kind' = 'break_start' limit 1;
  return jsonb_build_object('d', w.d, 'next', nxt, 'can_break', (h_in and not h_out and not h_bs),
                            'break_since', case when h_bs and not h_be then bs_ts end, 'punches', ps);
end $$;
revoke all on function public.punch_today_state(uuid, text, timestamp) from public, anon, authenticated;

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
  return jsonb_build_object('ok', true, 'emp', me.emp_id, 'branch', me.branch,
    'enabled', coalesce(g.app_punch, false), 'lat', g.lat, 'lng', g.lng, 'radius', coalesce(g.radius_m, 100),
    'cred_id', k.cred_id, 'public_key', k.public_key, 'key_user', k.user_id,
    'today', public.punch_today_state(me.owner_id, me.emp_id));
end $$;
revoke all on function public.punch_ctx(text, uuid) from public;
grant execute on function public.punch_ctx(text, uuid) to anon;

drop function if exists public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision);
create or replace function public.punch_record(p_secret text, p_uid uuid, p_ok boolean, p_reason text,
                                               p_lat double precision, p_lng double precision, p_acc double precision, p_dist double precision,
                                               p_intent text default 'main')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me record; v_now timestamp := now() at time zone 'Asia/Riyadh'; v_ts text; w record; st jsonb; v_kind text; recent record;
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
  -- Double tap: one accepted punch per 2 minutes; answer with the one already recorded.
  select a.kind as k, a.local_ts as t into recent from public.app_punches a
  where a.owner_id = me.owner_id and a.emp_id = me.emp_id and a.ok and not a.cancelled and a.at > now() - interval '2 minutes'
  order by a.at desc limit 1;
  if found then return jsonb_build_object('ok', true, 'dup', true, 'kind', recent.k, 'ts', recent.t); end if;

  select * into w from public.punch_shift_day(me.owner_id, me.emp_id, v_now);
  st := public.punch_today_state(me.owner_id, me.emp_id, v_now);
  if st ->> 'next' = 'done' then return jsonb_build_object('ok', false, 'error', 'ALREADY_DONE'); end if;
  if p_intent = 'break' then
    if (st ->> 'can_break')::boolean then v_kind := 'break_start';
    else return jsonb_build_object('ok', false, 'error', 'BREAK_NOT_ALLOWED'); end if;
  else
    v_kind := st ->> 'next';
  end if;

  insert into public.attendance (owner_id, emp_id, d, punches)
  values (me.owner_id, me.emp_id, w.d::text, array[v_ts])
  on conflict (owner_id, emp_id, d) do update
    set punches = case when v_ts = any(coalesce(public.attendance.punches, '{}')) then public.attendance.punches
                       else coalesce(public.attendance.punches, '{}') || v_ts end;
  insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, kind)
  values (me.owner_id, me.emp_id, w.d::text, v_ts, p_lat, p_lng, p_acc, p_dist, true, v_kind);
  return jsonb_build_object('ok', true, 'kind', v_kind, 'ts', v_ts, 'd', w.d,
                            'today', public.punch_today_state(me.owner_id, me.emp_id, v_now));
end $$;
revoke all on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text) from public;
grant execute on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text) to anon;
