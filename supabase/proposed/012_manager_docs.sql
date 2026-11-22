drop function if exists public.mgr_team();
create function public.mgr_team()
returns table (
  emp_id text, name text, "position" text, branch text, cat text,
  shift_in text, shift_out text, rest_day text, dow jsonb, hist jsonb, phone text,
  nationality text, iq_end text, hc_end text
)
language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.position, e.branch, e.cat,
         e.shift_in, e.shift_out, e.rest_day, e.dow, e.hist, e.phone,
         e.nationality, e.iq_end, e.hc_end
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id
  where public.is_branch_manager()
    and coalesce(e.status, 'active') <> 'inactive'
    and e.cat = 'موظف فرع'
    and e.name !~ '(تجريبي|اختبار)'
  order by e.branch, e.name
$$;
revoke all on function public.mgr_team() from public, anon;
grant execute on function public.mgr_team() to authenticated;
