-- 014 · App-account status for HR + automatic annual-leave balance
--
-- Leave balance rule (Saudi Labor Law art. 109, accrual method):
--   * accrues daily from the anchor date: the employee's opening balance date (extra.leaveOpening.d)
--     or, if none was entered, the start date;
--   * rate = the employee's annual entitlement (annual_leave, else the company default, else 21 days/year),
--     raised to at least 30 days/year from the fifth service anniversary;
--   * balance = opening days + accrued − annual leave recorded since the anchor (including booked future leave);
--   * pending annual-leave requests are reported separately so the app can show what is left after them.

-- Login accounts that belong to one employee (email or phone sign-in).
create or replace function public.emp_user_ids(p_owner uuid, p_emp text)
returns setof uuid
language sql stable security definer set search_path = public, auth as $$
  select u.id
  from public.employees e
  join auth.users u
    on (lower(u.email) = lower(trim(e.extra ->> 'email')) or lower(u.email) = public.phone_email(e.phone))
  where e.owner_id = p_owner and e.id = p_emp and u.email_confirmed_at is not null
$$;
revoke all on function public.emp_user_ids(uuid, text) from public, anon, authenticated;

create or replace function public.hr_account_status()
returns table (
  emp_id text, signed_up boolean, via text, last_sign_in timestamptz, push boolean,
  invite_sent timestamptz, invite_used timestamptz, invite_expires timestamptz
)
language sql stable security definer set search_path = public, auth as $$
  select e.id,
         u.id is not null,
         case when u.id is null then null when u.email like '%@phone.ove-hr.app' then 'phone' else 'email' end,
         u.last_sign_in_at,
         coalesce(exists (select 1 from public.web_push_subs s where s.user_id = u.id), false),
         i.created_at, i.used_at, i.expires_at
  from public.employees e
  left join lateral (
    select uu.id, uu.email, uu.last_sign_in_at from auth.users uu
    where uu.email_confirmed_at is not null
      and (lower(uu.email) = lower(trim(e.extra ->> 'email')) or lower(uu.email) = public.phone_email(e.phone))
    order by uu.last_sign_in_at desc nulls last
    limit 1
  ) u on true
  left join public.phone_invites i on i.owner_id = e.owner_id and i.emp_id = e.id
  where e.owner_id = auth.uid()
    and exists (select 1 from public.hr_owners h where h.user_id = auth.uid())
$$;

create or replace function public.leave_balance_of(p_owner uuid, p_emp text, p_as_of date default current_date)
returns table (
  since date, opening numeric, base_rate numeric, rate numeric, accrued numeric,
  used numeric, pending numeric, balance numeric, service_years numeric
)
language plpgsql stable security definer set search_path = public as $$
declare
  e public.employees%rowtype;
  v_start date;
  v_anchor date;
  v_open numeric := 0;
  v_cfg numeric;
  v_base numeric;
  v_five date;
  v_acc numeric;
  v_used numeric;
  v_pend numeric;
begin
  select * into e from public.employees x where x.owner_id = p_owner and x.id = p_emp;
  if not found then return; end if;

  if coalesce(e.start_date::text, '') ~ '^\d{4}-\d{2}-\d{2}$' then v_start := e.start_date::text::date; end if;
  if coalesce(e.extra -> 'leaveOpening' ->> 'd', '') ~ '^\d{4}-\d{2}-\d{2}$' then
    v_anchor := (e.extra -> 'leaveOpening' ->> 'd')::date;
    v_open := coalesce(nullif(e.extra -> 'leaveOpening' ->> 'days', '')::numeric, 0);
  else
    v_anchor := v_start;
  end if;

  select nullif(s.cfg -> 'cfg' ->> 'annual', '')::numeric into v_cfg from public.settings s where s.owner_id = p_owner limit 1;
  v_base := coalesce(nullif(nullif(e.annual_leave::text, ''), '0')::numeric, v_cfg, 21);

  -- Pending annual-leave requests (calendar days, like the admin approval).
  select coalesce(sum(r.to_d - r.from_d + 1), 0) into v_pend
  from public.leave_requests r
  where r.owner_id = p_owner and r.emp_id = p_emp and r.status = 'pending' and r.type = 'سنوية';

  if v_anchor is null then
    return query select null::date, null::numeric, v_base, v_base, null::numeric, null::numeric, v_pend, null::numeric, null::numeric;
    return;
  end if;

  v_five := case when v_start is not null then (v_start + interval '5 years')::date end;
  if v_base >= 30 or v_five is null or v_five >= p_as_of then
    v_acc := greatest(p_as_of - v_anchor, 0) * v_base / 365.0;
  elsif v_five <= v_anchor then
    v_acc := greatest(p_as_of - v_anchor, 0) * 30 / 365.0;
  else
    v_acc := (v_five - v_anchor) * v_base / 365.0 + (p_as_of - v_five) * 30 / 365.0;
  end if;

  select coalesce(sum(l.days::numeric), 0) into v_used
  from public.leaves l
  where l.owner_id = p_owner and l.emp_id = p_emp and l.type = 'سنوية' and l.from_d::text >= v_anchor::text;

  return query select
    v_anchor,
    round(v_open, 1),
    v_base,
    case when v_five is not null and v_five <= p_as_of then greatest(v_base, 30) else v_base end,
    round(v_acc, 1),
    round(v_used, 1),
    v_pend::numeric,
    round(v_open + v_acc - v_used, 1),
    case when v_start is null then null else round((p_as_of - v_start) / 365.25, 2) end;
end $$;
revoke all on function public.leave_balance_of(uuid, text, date) from public, anon, authenticated;

create or replace function public.my_leave_balance()
returns table (
  since date, opening numeric, base_rate numeric, rate numeric, accrued numeric,
  used numeric, pending numeric, balance numeric, service_years numeric
)
language sql stable security definer set search_path = public as $$
  select b.* from public.my_employee() me, lateral public.leave_balance_of(me.owner_id, me.emp_id, current_date) b
$$;

create or replace function public.hr_leave_balances(p_as_of date default current_date)
returns table (
  emp_id text, since date, opening numeric, base_rate numeric, rate numeric, accrued numeric,
  used numeric, pending numeric, balance numeric, service_years numeric
)
language sql stable security definer set search_path = public as $$
  select e.id, b.*
  from public.employees e
  cross join lateral public.leave_balance_of(e.owner_id, e.id, p_as_of) b
  where e.owner_id = auth.uid()
    and exists (select 1 from public.hr_owners h where h.user_id = auth.uid())
    and coalesce(e.status, 'active') <> 'inactive'
$$;

revoke all on function public.hr_account_status() from public, anon;
revoke all on function public.my_leave_balance() from public, anon;
revoke all on function public.hr_leave_balances(date) from public, anon;
grant execute on function public.hr_account_status() to authenticated;
grant execute on function public.my_leave_balance() to authenticated;
grant execute on function public.hr_leave_balances(date) to authenticated;
