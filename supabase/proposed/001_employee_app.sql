-- =====================================================================
-- OVE HR — Employee mobile app: proposed database changes (NOT APPLIED)
-- Target: Lovable Cloud project bxplaaxehxftumjsudxu
--
-- Principles:
--   * Existing HR tables are NOT altered and get NO new policies.
--     Employees never read HR tables directly; they call the
--     security-definer functions below, which return only safe fields.
--   * Purely additive: 3 new tables, functions, triggers. Nothing dropped.
--   * An employee is linked to a login by the email HR types into the
--     employee form (stored in employees.extra->>'email').
--     REQUIRES "Confirm email" to stay ON in Auth settings, otherwise
--     someone could sign up with an employee's email without owning it.
-- =====================================================================

-- ---------- 1. Who is the logged-in employee? ----------
create or replace function public.my_employee()
returns table (owner_id uuid, emp_id text)
language sql stable security definer set search_path = public as $$
  select e.owner_id, e.id
  from public.employees e
  where (auth.jwt() ->> 'email') is not null
    and lower(e.extra ->> 'email') = lower(auth.jwt() ->> 'email')
    and coalesce(e.status, 'active') <> 'inactive'
  limit 1
$$;

-- ---------- 2. Read-only views of the employee's own data ----------
-- Profile: safe columns only (no HR notes, no ID numbers).
create or replace function public.my_profile()
returns table (
  emp_id text, name text, "position" text, branch text, cat text,
  shift_in text, shift_out text, rest_day text, dow jsonb, hist jsonb,
  start_date text, annual_leave text, phone text
)
language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.position, e.branch, e.cat,
         e.shift_in, e.shift_out, e.rest_day, e.dow, e.hist,
         e.start_date, e.annual_leave, e.phone
  from public.employees e
  join public.my_employee() me on me.owner_id = e.owner_id and me.emp_id = e.id
$$;

-- Roster overrides for a date range (dates are 'YYYY-MM-DD' text in this schema).
create or replace function public.my_roster(p_from text, p_to text)
returns table (d text, cell jsonb)
language sql stable security definer set search_path = public as $$
  select r.d, r.cell
  from public.roster r
  join public.my_employee() me on me.owner_id = r.owner_id and me.emp_id = r.emp_id
  where r.d between p_from and p_to
$$;

-- Approved leaves (as recorded by HR) overlapping a date range.
create or replace function public.my_leaves(p_from text, p_to text)
returns table (id text, from_d text, to_d text, type text, days numeric)
language sql stable security definer set search_path = public as $$
  select l.id, l.from_d, l.to_d, l.type, l.days
  from public.leaves l
  join public.my_employee() me on me.owner_id = l.owner_id and me.emp_id = l.emp_id
  where l.from_d <= p_to and l.to_d >= p_from
$$;

-- Weeks HR has published (week start dates only, no other employees' data).
create or replace function public.my_published_weeks()
returns table (week text, ver int, at text)
language sql stable security definer set search_path = public as $$
  select p.week, p.ver, p.at
  from public.schedule_pubs p
  join public.my_employee() me on me.owner_id = p.owner_id
$$;

-- ---------- 3. Leave requests (new) ----------
create table if not exists public.leave_requests (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null,                       -- the HR account that owns the employee
  emp_id      text not null,
  user_id     uuid not null default auth.uid(),    -- the employee's login
  type        text not null check (type in ('سنوية','مرضية','بدون راتب','أخرى')),
  from_d      date not null,
  to_d        date not null,
  reason      text not null default '' check (char_length(reason) <= 500),
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_at  timestamptz,
  decision_note text not null default '',
  created_at  timestamptz not null default now(),
  check (to_d >= from_d)
);
create index if not exists leave_requests_owner_idx on public.leave_requests (owner_id, status);
create index if not exists leave_requests_user_idx  on public.leave_requests (user_id, created_at desc);

alter table public.leave_requests enable row level security;
grant select, update on public.leave_requests to authenticated;

-- Employee: read own requests only.
create policy "employee_read_own_requests" on public.leave_requests
  for select to authenticated using (user_id = auth.uid());
-- HR owner: read and decide on requests for their employees.
create policy "hr_read_requests" on public.leave_requests
  for select to authenticated using (owner_id = auth.uid());
create policy "hr_decide_requests" on public.leave_requests
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- No INSERT policy: employees submit through the function below,
-- which fills owner/emp from the login so they can't be forged.

create or replace function public.submit_leave_request(
  p_type text, p_from date, p_to date, p_reason text default ''
) returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; new_id uuid;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_to < p_from then raise exception 'BAD_RANGE'; end if;
  if p_to - p_from > 60 then raise exception 'TOO_LONG'; end if;
  if exists (select 1 from public.leave_requests r
             where r.user_id = auth.uid() and r.status = 'pending'
               and r.from_d <= p_to and r.to_d >= p_from) then
    raise exception 'OVERLAP';
  end if;
  insert into public.leave_requests (owner_id, emp_id, user_id, type, from_d, to_d, reason)
  values (me.owner_id, me.emp_id, auth.uid(), p_type, p_from, p_to, left(coalesce(p_reason, ''), 500))
  returning id into new_id;
  return new_id;
end $$;

-- Employee may cancel (delete) their own request while it is still pending.
create or replace function public.cancel_leave_request(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.leave_requests
  where id = p_id and user_id = auth.uid() and status = 'pending'
$$;

-- ---------- 4. Notifications + push tokens (new) ----------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  kind       text not null,            -- 'leave_approved' | 'leave_rejected' | 'schedule_published'
  title      text not null,
  body       text not null default '',
  ref        text,                     -- leave request id or week
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
grant select, update on public.notifications to authenticated;
create policy "own_notifications_read" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "own_notifications_mark_read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null default auth.uid(),
  platform   text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
grant select, insert, update, delete on public.push_tokens to authenticated;
create policy "own_push_tokens" on public.push_tokens
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- A phone's token moves to whoever logs in on it (a shared device must not
-- keep notifying the previous employee). RLS alone can't reassign another
-- user's row, so this runs as definer and only ever assigns to the caller.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), coalesce(p_platform, ''), now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now()
$$;

-- ---------- 5. Triggers that create notifications ----------
create or replace function public.notify_leave_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('approved','rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    insert into public.notifications (user_id, kind, title, body, ref)
    values (
      new.user_id,
      'leave_' || new.status,
      case new.status when 'approved' then 'تمت الموافقة على إجازتك' else 'تم رفض طلب الإجازة' end,
      new.type || ' · ' || new.from_d || ' إلى ' || new.to_d
        || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
      new.id::text
    );
  end if;
  return new;
end $$;
create trigger leave_requests_decision
  before update of status on public.leave_requests
  for each row execute function public.notify_leave_decision();

create or replace function public.notify_schedule_published() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select u.id, 'schedule_published', 'تم نشر جدول الدوام',
         'جدول الأسبوع الذي يبدأ ' || new.week, new.week
  from public.employees e
  join auth.users u on lower(u.email) = lower(e.extra ->> 'email')
  where e.owner_id = new.owner_id
    and coalesce(e.status, 'active') <> 'inactive'
    and u.email_confirmed_at is not null;
  return new;
end $$;
create trigger schedule_pubs_notify
  after insert on public.schedule_pubs
  for each row execute function public.notify_schedule_published();

-- ---------- 6. Lock down function execution ----------
revoke all on function public.my_employee() from public, anon;
revoke all on function public.my_profile() from public, anon;
revoke all on function public.my_roster(text, text) from public, anon;
revoke all on function public.my_leaves(text, text) from public, anon;
revoke all on function public.my_published_weeks() from public, anon;
revoke all on function public.submit_leave_request(text, date, date, text) from public, anon;
revoke all on function public.cancel_leave_request(uuid) from public, anon;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.my_employee(), public.my_profile(),
  public.my_roster(text, text), public.my_leaves(text, text), public.my_published_weeks(),
  public.submit_leave_request(text, date, date, text), public.cancel_leave_request(uuid),
  public.register_push_token(text, text)
  to authenticated;
revoke all on function public.notify_leave_decision() from public, anon, authenticated;
revoke all on function public.notify_schedule_published() from public, anon, authenticated;

-- Step 2 (separate, later): sending the actual phone push.
-- An Edge Function reads new rows in `notifications`, looks up `push_tokens`
-- for that user, and posts them to Expo's push API (exp.host). Shown before deploying.
