-- =====================================================================
-- OVE HR — Employee app, phase 2 (NOT APPLIED until you run it)
-- Adds: document expiry info, own attendance, shift swap requests.
-- Purely additive: 1 new table, new functions, 1 trigger. Nothing dropped,
-- no existing table or row is changed. Safe to run once.
-- Requires 001_employee_app.sql (my_employee, notifications) to exist.
-- =====================================================================

-- ---------- 1. Extra profile details (documents + grace) ----------
-- Only expiry DATES are returned, never the ID / certificate numbers.
create or replace function public.my_details()
returns table (
  cat text, nationality text, status text,
  hc_end text, iq_end text,
  grace int
)
language sql stable security definer set search_path = public as $$
  select e.cat, e.nationality, e.status,
         e.hc_end, e.iq_end,
         coalesce(
           case when e.grace_minutes ~ '^\d{1,3}$' then e.grace_minutes::int end,
           case when (s.cfg -> 'cfg' ->> 'grace') ~ '^\d{1,3}$' then (s.cfg -> 'cfg' ->> 'grace')::int end,
           15
         )
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id and me.emp_id = e.id
  left join public.settings s on s.owner_id = e.owner_id
$$;

-- ---------- 2. Own attendance (fingerprint punches) ----------
create or replace function public.my_attendance(p_from text, p_to text)
returns table (d text, punches text[], man jsonb, appr jsonb)
language sql stable security definer set search_path = public as $$
  select a.d, a.punches, a.man, a.appr
  from public.attendance a
  join public.my_employee() me on me.owner_id = a.owner_id and me.emp_id = a.emp_id
  where a.d between p_from and p_to
$$;

-- ---------- 3. Shift swap requests ----------
-- Colleagues list: names and branch only, active staff of the same company.
create or replace function public.my_colleagues()
returns table (emp_id text, name text, branch text)
language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.branch
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id
  where e.id <> me.emp_id and coalesce(e.status, 'active') <> 'inactive'
  order by e.name
$$;

create table if not exists public.shift_swaps (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null,                     -- the HR account
  requester_emp  text not null,
  requester_user uuid not null default auth.uid(),
  colleague_emp  text not null,
  d              date not null,                     -- the day both employees swap their shifts
  note           text not null default '' check (char_length(note) <= 300),
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  decision_note  text not null default '',
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  check (requester_emp <> colleague_emp)
);
create index if not exists shift_swaps_owner_idx on public.shift_swaps (owner_id, status);
create index if not exists shift_swaps_user_idx  on public.shift_swaps (requester_user, created_at desc);

alter table public.shift_swaps enable row level security;
grant select, update on public.shift_swaps to authenticated;
create policy "employee_read_own_swaps" on public.shift_swaps
  for select to authenticated using (requester_user = auth.uid());
create policy "hr_read_swaps" on public.shift_swaps
  for select to authenticated using (owner_id = auth.uid());
create policy "hr_decide_swaps" on public.shift_swaps
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- No INSERT policy: employees submit through submit_shift_swap().

create or replace function public.submit_shift_swap(p_colleague text, p_date date, p_note text default '')
returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; new_id uuid;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_colleague = me.emp_id then raise exception 'SELF_SWAP'; end if;
  if not exists (select 1 from public.employees e
                 where e.owner_id = me.owner_id and e.id = p_colleague
                   and coalesce(e.status, 'active') <> 'inactive') then
    raise exception 'BAD_COLLEAGUE';
  end if;
  if p_date < current_date or p_date > current_date + 60 then raise exception 'BAD_DATE'; end if;
  if exists (select 1 from public.shift_swaps s
             where s.requester_user = auth.uid() and s.d = p_date and s.status = 'pending') then
    raise exception 'DUPLICATE';
  end if;
  insert into public.shift_swaps (owner_id, requester_emp, requester_user, colleague_emp, d, note)
  values (me.owner_id, me.emp_id, auth.uid(), p_colleague, p_date, left(coalesce(p_note, ''), 300))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.cancel_shift_swap(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.shift_swaps
  where id = p_id and requester_user = auth.uid() and status = 'pending'
$$;

-- Notify the requester of the decision, and the colleague when it is approved.
create or replace function public.notify_swap_decision() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare req_name text; col_name text;
begin
  if new.status <> old.status and new.status in ('approved','rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    select name into req_name from public.employees where owner_id = new.owner_id and id = new.requester_emp;
    select name into col_name from public.employees where owner_id = new.owner_id and id = new.colleague_emp;
    insert into public.notifications (user_id, kind, title, body, ref)
    values (
      new.requester_user,
      'swap_' || new.status,
      case new.status when 'approved' then 'تمت الموافقة على تبديل الوردية' else 'تم رفض طلب تبديل الوردية' end,
      'مع ' || coalesce(col_name, '') || ' · ' || new.d
        || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
      new.id::text
    );
    if new.status = 'approved' then
      insert into public.notifications (user_id, kind, title, body, ref)
      select u.id, 'swap_assigned', 'تم تبديل ورديتك',
             'بدّلت الإدارة ورديتك مع ' || coalesce(req_name, '') || ' يوم ' || new.d, new.id::text
      from public.employees e
      join auth.users u on lower(u.email) = lower(e.extra ->> 'email')
      where e.owner_id = new.owner_id and e.id = new.colleague_emp and u.email_confirmed_at is not null;
    end if;
  end if;
  return new;
end $$;
create trigger shift_swaps_decision
  before update of status on public.shift_swaps
  for each row execute function public.notify_swap_decision();

-- ---------- 4. Lock down function execution ----------
revoke all on function public.my_details() from public, anon;
revoke all on function public.my_attendance(text, text) from public, anon;
revoke all on function public.my_colleagues() from public, anon;
revoke all on function public.submit_shift_swap(text, date, text) from public, anon;
revoke all on function public.cancel_shift_swap(uuid) from public, anon;
revoke all on function public.notify_swap_decision() from public, anon, authenticated;
grant execute on function public.my_details(), public.my_attendance(text, text), public.my_colleagues(),
  public.submit_shift_swap(text, date, text), public.cancel_shift_swap(uuid)
  to authenticated;
