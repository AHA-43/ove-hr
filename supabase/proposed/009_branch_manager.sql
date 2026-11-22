create or replace function public.is_branch_manager()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.employees e
    join public.my_employee() me on me.owner_id = e.owner_id and me.emp_id = e.id
    where e.extra ->> 'role' = 'branch_manager'
  )
$$;

create or replace function public.mgr_team()
returns table (
  emp_id text, name text, "position" text, branch text, cat text,
  shift_in text, shift_out text, rest_day text, dow jsonb, hist jsonb, phone text
)
language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.position, e.branch, e.cat,
         e.shift_in, e.shift_out, e.rest_day, e.dow, e.hist, e.phone
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id
  where public.is_branch_manager()
    and coalesce(e.status, 'active') <> 'inactive'
    and e.cat = 'موظف فرع'
    and e.name !~ '(تجريبي|اختبار)'
  order by e.branch, e.name
$$;

create or replace function public.mgr_roster(p_from text, p_to text)
returns table (emp_id text, d text, cell jsonb)
language sql stable security definer set search_path = public as $$
  select r.emp_id, r.d, r.cell
  from public.roster r
  join public.my_employee() me on me.owner_id = r.owner_id
  where public.is_branch_manager() and r.d between p_from and p_to
$$;

create or replace function public.mgr_leaves(p_from text, p_to text)
returns table (emp_id text, id text, from_d text, to_d text, type text, days numeric)
language sql stable security definer set search_path = public as $$
  select l.emp_id, l.id, l.from_d, l.to_d, l.type, l.days
  from public.leaves l
  join public.my_employee() me on me.owner_id = l.owner_id
  where public.is_branch_manager() and l.from_d <= p_to and l.to_d >= p_from
$$;

create or replace function public.mgr_attendance(p_from text, p_to text)
returns table (emp_id text, d text, punches text[])
language sql stable security definer set search_path = public as $$
  select a.emp_id, a.d, a.punches
  from public.attendance a
  join public.my_employee() me on me.owner_id = a.owner_id
  where public.is_branch_manager() and a.d between p_from and p_to
$$;

revoke all on function public.is_branch_manager() from public, anon;
revoke all on function public.mgr_team() from public, anon;
revoke all on function public.mgr_roster(text, text) from public, anon;
revoke all on function public.mgr_leaves(text, text) from public, anon;
revoke all on function public.mgr_attendance(text, text) from public, anon;
grant execute on function public.is_branch_manager(), public.mgr_team(), public.mgr_roster(text, text),
  public.mgr_leaves(text, text), public.mgr_attendance(text, text) to authenticated;

update public.employees set extra = coalesce(extra, '{}'::jsonb) || '{"role":"branch_manager"}'::jsonb
where id = 'm3' and owner_id in (select user_id from public.hr_owners);
