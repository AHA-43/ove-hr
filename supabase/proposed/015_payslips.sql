-- 015 · Payslips: HR "approves & pays" a month (atomically), each employee sees only their own payslip.

create table if not exists public.payroll_runs (
  owner_id  uuid not null default auth.uid(),
  month     text not null check (month ~ '^\d{4}-\d{2}$'),
  paid_at   timestamptz not null default now(),
  total     numeric(12, 2) not null default 0,
  count     int not null default 0,
  note      text not null default '' check (char_length(note) <= 300),
  primary key (owner_id, month)
);

create table if not exists public.payslips (
  owner_id     uuid not null default auth.uid(),
  emp_id       text not null,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  basic        numeric(10, 2) not null default 0,
  housing      numeric(10, 2) not null default 0,
  transport    numeric(10, 2) not null default 0,
  other_allow  numeric(10, 2) not null default 0,
  gross        numeric(10, 2) not null default 0,
  absence_days numeric(6, 2) not null default 0,
  absence_ded  numeric(10, 2) not null default 0,
  advance      numeric(10, 2) not null default 0,
  penalties    numeric(10, 2) not null default 0,
  net          numeric(10, 2) not null default 0,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  primary key (owner_id, emp_id, month),
  foreign key (owner_id, month) references public.payroll_runs (owner_id, month) on delete cascade deferrable initially deferred
);

alter table public.payroll_runs enable row level security;
alter table public.payslips enable row level security;
revoke all on public.payroll_runs from anon, authenticated;
revoke all on public.payslips from anon, authenticated;
grant select on public.payroll_runs, public.payslips to authenticated;
drop policy if exists "hr_read_runs" on public.payroll_runs;
create policy "hr_read_runs" on public.payroll_runs for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "hr_read_payslips" on public.payslips;
create policy "hr_read_payslips" on public.payslips for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
-- Writes only through hr_close_payroll / hr_reopen_payroll below.

-- p_rows: [{emp_id, basic, housing, transport, other_allow, gross, absence_days, absence_ded, advance, penalties, net, details}]
create or replace function public.hr_close_payroll(p_month text, p_rows jsonb, p_note text default '')
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  if p_month !~ '^\d{4}-\d{2}$' then raise exception 'BAD_MONTH'; end if;
  if exists (select 1 from public.payroll_runs where owner_id = auth.uid() and month = p_month) then raise exception 'ALREADY_PAID'; end if;

  insert into public.payroll_runs (owner_id, month, note) values (auth.uid(), p_month, left(coalesce(p_note, ''), 300));

  insert into public.payslips (owner_id, emp_id, month, basic, housing, transport, other_allow, gross,
                               absence_days, absence_ded, advance, penalties, net, details)
  select auth.uid(), x.emp_id, p_month,
         coalesce(x.basic, 0), coalesce(x.housing, 0), coalesce(x.transport, 0), coalesce(x.other_allow, 0),
         coalesce(x.gross, 0), coalesce(x.absence_days, 0), coalesce(x.absence_ded, 0), coalesce(x.advance, 0),
         coalesce(x.penalties, 0), coalesce(x.net, 0), coalesce(x.details, '{}'::jsonb)
  from jsonb_to_recordset(p_rows) as x(emp_id text, basic numeric, housing numeric, transport numeric, other_allow numeric,
                                        gross numeric, absence_days numeric, absence_ded numeric, advance numeric,
                                        penalties numeric, net numeric, details jsonb)
  join public.employees e on e.owner_id = auth.uid() and e.id = x.emp_id;
  get diagnostics n = row_count;

  update public.payroll_runs r
     set count = n, total = coalesce((select sum(p.net) from public.payslips p where p.owner_id = auth.uid() and p.month = p_month), 0)
   where r.owner_id = auth.uid() and r.month = p_month;
  return n;
end $$;

create or replace function public.hr_reopen_payroll(p_month text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  delete from public.payroll_runs where owner_id = auth.uid() and month = p_month; -- payslips cascade
end $$;

create or replace function public.my_payslips()
returns table (
  month text, paid_at timestamptz, basic numeric, housing numeric, transport numeric, other_allow numeric,
  gross numeric, absence_days numeric, absence_ded numeric, advance numeric, penalties numeric, net numeric, details jsonb
)
language sql stable security definer set search_path = public as $$
  select p.month, r.paid_at, p.basic, p.housing, p.transport, p.other_allow, p.gross,
         p.absence_days, p.absence_ded, p.advance, p.penalties, p.net, p.details
  from public.payslips p
  join public.payroll_runs r on r.owner_id = p.owner_id and r.month = p.month
  join public.my_employee() me on me.owner_id = p.owner_id and me.emp_id = p.emp_id
  order by p.month desc
$$;

create or replace function public.notify_payslip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select u, 'payslip', 'قسيمة الراتب جاهزة',
         'شهر ' || new.month || ' · الصافي ' || to_char(new.net, 'FM999999990.00') || ' ريال', new.month
  from public.emp_user_ids(new.owner_id, new.emp_id) u;
  return null;
end $$;
drop trigger if exists payslips_notify on public.payslips;
create trigger payslips_notify after insert on public.payslips for each row execute function public.notify_payslip();

revoke all on function public.hr_close_payroll(text, jsonb, text) from public, anon;
revoke all on function public.hr_reopen_payroll(text) from public, anon;
revoke all on function public.my_payslips() from public, anon;
revoke all on function public.notify_payslip() from public, anon, authenticated;
grant execute on function public.hr_close_payroll(text, jsonb, text) to authenticated;
grant execute on function public.hr_reopen_payroll(text) to authenticated;
grant execute on function public.my_payslips() to authenticated;
