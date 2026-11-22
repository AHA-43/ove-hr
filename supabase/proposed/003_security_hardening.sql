do $$
begin
  if (select count(*) from auth.users where lower(email) = lower('alhssn1422@gmail.com')) <> 1 then
    raise exception 'OWNER_ACCOUNT_NOT_FOUND';
  end if;
end $$;

create table if not exists public.hr_owners (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.hr_owners enable row level security;
revoke all on public.hr_owners from anon, authenticated;

insert into public.hr_owners (user_id)
select id from auth.users where lower(email) = lower('alhssn1422@gmail.com')
on conflict do nothing;

create or replace function public.my_employee()
returns table (owner_id uuid, emp_id text)
language sql stable security definer set search_path = public as $$
  select e.owner_id, e.id
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  where (auth.jwt() ->> 'email') is not null
    and lower(trim(e.extra ->> 'email')) = lower(trim(auth.jwt() ->> 'email'))
    and coalesce(e.status, 'active') <> 'inactive'
  order by e.id
  limit 1
$$;

create or replace function public.notify_schedule_published() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = new.owner_id) then
    return new;
  end if;
  insert into public.notifications (user_id, kind, title, body, ref)
  select u.id, 'schedule_published', 'تم نشر جدول الدوام',
         'جدول الأسبوع الذي يبدأ ' || new.week, new.week
  from public.employees e
  join auth.users u on lower(u.email) = lower(trim(e.extra ->> 'email'))
  where e.owner_id = new.owner_id
    and coalesce(e.status, 'active') <> 'inactive'
    and u.email_confirmed_at is not null;
  return new;
end $$;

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
      join auth.users u on lower(u.email) = lower(trim(e.extra ->> 'email'))
      where e.owner_id = new.owner_id and e.id = new.colleague_emp and u.email_confirmed_at is not null;
    end if;
  end if;
  return new;
end $$;

create or replace function public.cap_pending_requests() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if tg_table_name = 'leave_requests' then
    select count(*) into n from public.leave_requests where user_id = new.user_id and status = 'pending';
  else
    select count(*) into n from public.shift_swaps where requester_user = new.requester_user and status = 'pending';
  end if;
  if n >= 10 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  return new;
end $$;

drop trigger if exists leave_requests_cap on public.leave_requests;
create trigger leave_requests_cap
  before insert on public.leave_requests
  for each row execute function public.cap_pending_requests();

drop trigger if exists shift_swaps_cap on public.shift_swaps;
create trigger shift_swaps_cap
  before insert on public.shift_swaps
  for each row execute function public.cap_pending_requests();

revoke all on public.leave_requests, public.notifications, public.push_tokens, public.shift_swaps from anon, authenticated;
grant select, update on public.leave_requests to authenticated;
grant select, update on public.shift_swaps to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;

revoke all on public.employees, public.attendance, public.roster, public.overrides, public.leaves,
  public.aliases, public.orphan_punches, public.att_months, public.raw_imports, public.closed_months,
  public.schedule_pubs, public.audit_log, public.settings from anon;
revoke truncate, references, trigger on public.employees, public.attendance, public.roster, public.overrides,
  public.leaves, public.aliases, public.orphan_punches, public.att_months, public.raw_imports,
  public.closed_months, public.schedule_pubs, public.audit_log, public.settings from authenticated;
revoke all on sequence public.audit_log_id_seq from anon;

revoke all on function public.my_employee() from public, anon;
revoke all on function public.my_profile() from public, anon;
revoke all on function public.my_roster(text, text) from public, anon;
revoke all on function public.my_leaves(text, text) from public, anon;
revoke all on function public.my_published_weeks() from public, anon;
revoke all on function public.submit_leave_request(text, date, date, text) from public, anon;
revoke all on function public.cancel_leave_request(uuid) from public, anon;
revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.my_details() from public, anon;
revoke all on function public.my_attendance(text, text) from public, anon;
revoke all on function public.my_colleagues() from public, anon;
revoke all on function public.submit_shift_swap(text, date, text) from public, anon;
revoke all on function public.cancel_shift_swap(uuid) from public, anon;
revoke all on function public.cap_pending_requests() from public, anon, authenticated;
