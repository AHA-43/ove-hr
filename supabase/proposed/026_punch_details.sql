-- 026 · App punch details: the phone (for HR) and each employee's own punches with place + range status,
--       like the punch details sheet of other HR apps.
alter table public.app_punches add column if not exists device text not null default '';

drop function if exists public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text);
create or replace function public.punch_record(p_secret text, p_uid uuid, p_ok boolean, p_reason text,
                                               p_lat double precision, p_lng double precision, p_acc double precision, p_dist double precision,
                                               p_intent text default 'main', p_device text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me record; v_now timestamp := now() at time zone 'Asia/Riyadh'; v_ts text; w record; st jsonb; v_kind text; recent record;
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
  insert into public.app_punches (owner_id, emp_id, d, local_ts, lat, lng, accuracy, distance, ok, kind, device)
  values (me.owner_id, me.emp_id, w.d::text, v_ts, p_lat, p_lng, p_acc, p_dist, true, v_kind, left(coalesce(p_device, ''), 120));
  return jsonb_build_object('ok', true, 'kind', v_kind, 'ts', v_ts, 'd', w.d,
                            'today', public.punch_today_state(me.owner_id, me.emp_id, v_now));
end $$;
revoke all on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text, text) from public;
grant execute on function public.punch_record(text, uuid, boolean, text, double precision, double precision, double precision, double precision, text, text) to anon;

-- The employee's own app punches in a date range (type, where, distance from the branch).
create or replace function public.my_app_punches(p_from text, p_to text)
returns table (d text, local_ts text, kind text, distance double precision, accuracy double precision,
               lat double precision, lng double precision, radius int, device text)
language sql stable security definer set search_path = public as $$
  select a.d, a.local_ts, a.kind, a.distance, a.accuracy, a.lat, a.lng, coalesce(g.radius_m, 100), a.device
  from public.app_punches a
  join public.my_employee() me on me.owner_id = a.owner_id and me.emp_id = a.emp_id
  left join public.employees e on e.owner_id = a.owner_id and e.id = a.emp_id
  left join public.branch_geo g on g.owner_id = a.owner_id and g.branch = e.branch
  where a.ok and not a.cancelled and a.d between p_from and p_to
  order by a.local_ts
$$;
revoke all on function public.my_app_punches(text, text) from public, anon;
grant execute on function public.my_app_punches(text, text) to authenticated;
