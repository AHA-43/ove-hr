-- 033 · Absence alerts and the owner's daily summary only count employees who registered a phone for app punching.
-- Employees who have not registered yet still punch on the old device, whose data is imported later; counting them
-- would send wrong "you haven't punched" alerts.

create or replace function public.remind_absent(p_now timestamp default (now() at time zone 'Asia/Riyadh'))
returns int
language plpgsql security definer set search_path = public as $$
declare n1 int; n2 int;
begin
  perform pg_advisory_xact_lock(hashtext('ove.remind_absent'));
  drop table if exists _abs;
  create temp table _abs on commit drop as
  select e.owner_id, e.id as emp_id, e.name, e.branch, s.t_in, p_now::date as d
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  join public.branch_geo g on g.owner_id = e.owner_id and g.branch = e.branch and g.app_punch and g.lat is not null
  join public.punch_keys k on k.owner_id = e.owner_id and k.emp_id = e.id
  cross join lateral (select public.shift_start_on(e.owner_id, e.id, p_now::date) as t_in) s
  where coalesce(e.status, 'active') <> 'inactive'
    and s.t_in ~ '^\d{1,2}:\d{2}$'
    and (p_now::date + s.t_in::time) <= p_now - interval '15 minutes'
    and (p_now::date + s.t_in::time) >= p_now - interval '150 minutes'
    and not exists (select 1 from public.attendance a where a.owner_id = e.owner_id and a.emp_id = e.id and a.d = p_now::date::text
                    and coalesce(array_length(a.punches, 1), 0) > 0)
    and not exists (select 1 from public.app_punches ap where ap.owner_id = e.owner_id and ap.emp_id = e.id and ap.ok and not ap.cancelled and ap.d = p_now::date::text);

  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'absent_nudge', 'لم تبصم بعد',
         'بدأ دوامك الساعة ' || a.t_in || '. بصّم الآن أو كلّم مديرك لو عندك ظرف.', a.emp_id || ' ' || a.d::text
  from _abs a cross join lateral public.emp_user_ids(a.owner_id, a.emp_id) as uu(uid)
  where not exists (select 1 from public.notifications x where x.user_id = uu.uid and x.kind = 'absent_nudge' and x.ref = a.emp_id || ' ' || a.d::text);
  get diagnostics n1 = row_count;

  insert into public.notifications (user_id, kind, title, body, ref)
  select a.owner_id, 'absent_owner', 'موظف لم يبصم',
         a.name || ' · ' || coalesce(a.branch, '') || ' · دوامه بدأ الساعة ' || a.t_in, a.emp_id || ' ' || a.d::text
  from _abs a
  where not exists (select 1 from public.notifications x where x.user_id = a.owner_id and x.kind = 'absent_owner' and x.ref = a.emp_id || ' ' || a.d::text);
  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;
revoke all on function public.remind_absent(timestamp) from public, anon, authenticated;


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
      join public.punch_keys k on k.owner_id = e.owner_id and k.emp_id = e.id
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

