-- The employee's own branch location, so the branch chip on the home screen can open it in Maps.
create or replace function public.my_branch_geo()
returns table (branch text, lat double precision, lng double precision)
language sql stable security definer set search_path = public as $$
  select g.branch, g.lat, g.lng
  from public.my_employee() me
  join public.employees e on e.owner_id = me.owner_id and e.id = me.emp_id
  join public.branch_geo g on g.owner_id = me.owner_id and g.branch = e.branch
  where g.lat is not null and g.lng is not null
  limit 1
$$;
revoke all on function public.my_branch_geo() from public, anon;
grant execute on function public.my_branch_geo() to authenticated;
