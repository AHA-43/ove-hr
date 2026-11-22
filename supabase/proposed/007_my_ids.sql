create or replace function public.my_ids()
returns table (
  name_en text, nationality text, iq_no text, iq_end text, passport text,
  contract_no text, start_date text, end_date text
)
language sql stable security definer set search_path = public as $$
  select coalesce(e.extra ->> 'nameEn', ''), e.nationality, e.iq_no, e.iq_end,
         coalesce(e.extra ->> 'passport', ''), coalesce(e.extra ->> 'contractNo', ''),
         e.start_date, e.end_date
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id and me.emp_id = e.id
$$;

revoke all on function public.my_ids() from public, anon;
grant execute on function public.my_ids() to authenticated;
