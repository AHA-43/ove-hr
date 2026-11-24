-- 028 · Absence alert: 15+ minutes after a shift started and no punch at all (branches with app punching on only,
-- because device punches are imported later and would give false alarms). Employee gets a nudge, the owner gets one alert.
-- Runs inside the existing 15-minute worker cron (remind_shift_hook), nothing to redeploy.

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

create or replace function public.remind_shift_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  return public.remind_shift() + public.remind_absent();
end $$;
revoke all on function public.remind_shift_hook(text) from public;
grant execute on function public.remind_shift_hook(text) to anon, authenticated;
