-- 027 · Punch window: the app only accepts a punch from [shift start − before] to [shift end + after].
-- Per branch (public.branch_geo); defaults 60 min before and 120 min after.

alter table public.branch_geo add column if not exists window_before int not null default 60 check (window_before between 0 and 180);
alter table public.branch_geo add column if not exists window_after  int not null default 120 check (window_after between 0 and 300);

-- State of the window for an employee right now: none (no shift) | before | open | after, with opening/closing times (Riyadh).
create or replace function public.punch_window(p_owner uuid, p_emp text, p_now timestamp default (now() at time zone 'Asia/Riyadh'))
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w record; g record; br text; bef int := 60; aft int := 120; s_in text; s_out text; a timestamp; b timestamp; st text; t_open timestamp; t_close timestamp;
begin
  select e.branch into br from public.employees e where e.owner_id = p_owner and e.id = p_emp;
  select * into g from public.branch_geo where owner_id = p_owner and branch = br;
  if found then bef := g.window_before; aft := g.window_after; end if;
  select * into w from public.punch_shift_day(p_owner, p_emp, p_now);
  a := w.s0; b := w.e0;
  if a is null then
    -- Today's shift that has not started yet (further than 3 h away): the window simply has not opened.
    s_in := public.shift_start_on(p_owner, p_emp, p_now::date);
    if s_in ~ '^\d{1,2}:\d{2}$' then
      select coalesce(nullif(r.cell ->> 'out', ''), e.shift_out) into s_out
      from public.employees e left join public.roster r on r.owner_id = e.owner_id and r.emp_id = e.id and r.d = p_now::date::text
      where e.owner_id = p_owner and e.id = p_emp;
      if s_out ~ '^\d{1,2}:\d{2}$' then
        a := p_now::date + s_in::time; b := p_now::date + s_out::time;
        if b <= a then b := b + interval '1 day'; end if;
        if p_now >= a then a := null; b := null; end if;
      end if;
    end if;
  end if;
  if a is null then return jsonb_build_object('state', 'none'); end if;
  t_open := a - make_interval(mins => bef);
  t_close := b + make_interval(mins => aft);
  st := case when p_now < t_open then 'before' when p_now > t_close then 'after' else 'open' end;
  return jsonb_build_object('state', st, 'opens', to_char(t_open, 'YYYY-MM-DD"T"HH24:MI'), 'closes', to_char(t_close, 'YYYY-MM-DD"T"HH24:MI'),
                            'before', bef, 'after', aft);
end $$;
revoke all on function public.punch_window(uuid, text, timestamp) from public, anon, authenticated;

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
                            'break_since', case when h_bs and not h_be then bs_ts end, 'punches', ps,
                            'win', public.punch_window(p_owner, p_emp, p_now));
end $$;
revoke all on function public.punch_today_state(uuid, text, timestamp) from public, anon, authenticated;

-- punch_record: refuse outside the window (after the double-tap and "already done" checks).
create or replace function public.punch_record(p_secret text, p_uid uuid, p_ok boolean, p_reason text,
                                               p_lat double precision, p_lng double precision, p_acc double precision, p_dist double precision,
                                               p_intent text default 'main', p_device text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me record; v_now timestamp := now() at time zone 'Asia/Riyadh'; v_ts text; w record; st jsonb; v_kind text; recent record; win jsonb;
begin
  if not public.punch_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  select * into me from public.emp_of_user(p_uid);
  if not found then raise exception 'NO_EMPLOYEE'; end if;
  v_ts := to_char(v_now, 'YYYY-MM-DD"T"HH24:MI');
  if not p_ok then
    insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, reason, device)
    values (me.owner_id, me.emp_id, null, v_ts, p_lat, p_lng, p_acc, p_dist, false, left(coalesce(p_reason, ''), 80), left(coalesce(p_device, ''), 120));
    return jsonb_build_object('ok', false);
  end if;
  select a.kind as k, a.local_ts as t into recent from public.app_punches a
  where a.owner_id = me.owner_id and a.emp_id = me.emp_id and a.ok and not a.cancelled and a.at > now() - interval '2 minutes'
  order by a.at desc limit 1;
  if found then return jsonb_build_object('ok', true, 'dup', true, 'kind', recent.k, 'ts', recent.t); end if;
  select * into w from public.punch_shift_day(me.owner_id, me.emp_id, v_now);
  st := public.punch_today_state(me.owner_id, me.emp_id, v_now);
  if st ->> 'next' = 'done' then return jsonb_build_object('ok', false, 'error', 'ALREADY_DONE'); end if;
  win := st -> 'win';
  if win ->> 'state' <> 'open' then
    insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, reason, device)
    values (me.owner_id, me.emp_id, null, v_ts, p_lat, p_lng, p_acc, p_dist, false, 'WINDOW_' || upper(win ->> 'state'), left(coalesce(p_device, ''), 120));
    return jsonb_build_object('ok', false, 'error', 'OUTSIDE_WINDOW', 'win', win);
  end if;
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
  insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, kind, device)
  values (me.owner_id, me.emp_id, w.d::text, v_ts, p_lat, p_lng, p_acc, p_dist, true, v_kind, left(coalesce(p_device, ''), 120));
  return jsonb_build_object('ok', true, 'kind', v_kind, 'ts', v_ts, 'd', w.d,
                            'today', public.punch_today_state(me.owner_id, me.emp_id, v_now));
end $$;
revoke all on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text, text) from public;
grant execute on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text, text) to anon;
