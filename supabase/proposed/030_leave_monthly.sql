-- 030 · Leave accrual by completed months (1.75 days per month for a 21-day entitlement) instead of daily accrual.
create or replace function public.full_months(p_from date, p_to date)
returns int language sql immutable as $$
  select greatest(0, ((extract(year from p_to) - extract(year from p_from)) * 12 + extract(month from p_to) - extract(month from p_from)
         - case when extract(day from p_to) < extract(day from p_from) then 1 else 0 end))::int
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
  -- Monthly accrual: entitlement / 12 per COMPLETED month since the anchor (21 days/year = 1.75 per month),
  -- 30 / 12 = 2.5 per month from the fifth service anniversary.
  if v_base >= 30 or v_five is null or v_five >= p_as_of then
    v_acc := public.full_months(v_anchor, p_as_of) * v_base / 12.0;
  elsif v_five <= v_anchor then
    v_acc := public.full_months(v_anchor, p_as_of) * 30 / 12.0;
  else
    v_acc := public.full_months(v_anchor, v_five) * v_base / 12.0 + public.full_months(v_five, p_as_of) * 30 / 12.0;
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
