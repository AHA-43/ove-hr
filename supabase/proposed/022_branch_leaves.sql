-- 022 · "Who from my branch is off on those days?" shown in the leave request form.
-- Returns only first names and dates (no leave type, no reason) of same-branch colleagues,
-- from recorded leaves and leave requests still pending, overlapping [p_from, p_to] (max 60 days).
drop function if exists public.branch_leaves(date, date);
create function public.branch_leaves(p_from date, p_to date)
returns table (name text, from_d date, to_d date, pending boolean)
language sql stable security definer set search_path = public as $$
  with me as (
    select e.owner_id, e.id, e.branch from public.my_employee() m
    join public.employees e on e.owner_id = m.owner_id and e.id = m.emp_id
  ), mates as (
    select e.owner_id, e.id, split_part(trim(e.name), ' ', 1) as name
    from public.employees e, me
    where e.owner_id = me.owner_id and e.id <> me.id and coalesce(e.branch, '') <> ''
      and e.branch = me.branch and coalesce(e.status, 'active') <> 'inactive'
  )
  select x.name, x.from_d, x.to_d, x.pending from (
    select m.name, l.from_d::date as from_d, l.to_d::date as to_d, false as pending
    from public.leaves l join mates m on m.owner_id = l.owner_id and m.id = l.emp_id
    where l.from_d ~ '^\d{4}-\d{2}-\d{2}$' and l.to_d ~ '^\d{4}-\d{2}-\d{2}$'
    union all
    select m.name, r.from_d, r.to_d, true
    from public.leave_requests r join mates m on m.owner_id = r.owner_id and m.id = r.emp_id
    where r.status = 'pending'
  ) x
  where p_to >= p_from and p_to - p_from <= 60 and x.from_d <= p_to and x.to_d >= p_from
  order by x.from_d
  limit 30
$$;
revoke all on function public.branch_leaves(date, date) from public, anon;
grant execute on function public.branch_leaves(date, date) to authenticated;
