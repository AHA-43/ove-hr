create or replace function public.phone_email(p text)
returns text
language sql immutable set search_path = public as $$
  select case when d = '' then null else d || '@phone.ove-hr.app' end
  from (
    select case
      when x like '00%' then substr(x, 3)
      when x like '05%' and length(x) = 10 then '966' || substr(x, 2)
      when x like '5%' and length(x) = 9 then '966' || x
      else x
    end as d
    from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as x) a
  ) b
$$;

create table if not exists public.phone_invites (
  owner_id    uuid not null default auth.uid(),
  emp_id      text not null,
  code_hash   text not null,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  fails       int not null default 0,
  created_at  timestamptz not null default now(),
  primary key (owner_id, emp_id)
);
alter table public.phone_invites enable row level security;
revoke all on public.phone_invites from anon, authenticated;
grant select, insert, update, delete on public.phone_invites to authenticated;
drop policy if exists "hr_manage_invites" on public.phone_invites;
create policy "hr_manage_invites" on public.phone_invites
  for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.my_employee()
returns table (owner_id uuid, emp_id text)
language sql stable security definer set search_path = public as $$
  select e.owner_id, e.id
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  where (auth.jwt() ->> 'email') is not null
    and (
      lower(trim(e.extra ->> 'email')) = lower(trim(auth.jwt() ->> 'email'))
      or (lower(auth.jwt() ->> 'email') like '%@phone.ove-hr.app'
          and (auth.jwt() -> 'app_metadata' ->> 'phone_login') = 'true'
          and public.phone_email(e.phone) = lower(auth.jwt() ->> 'email'))
    )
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
  select distinct u.id, 'schedule_published', 'تم نشر جدول الدوام',
         'جدول الأسبوع الذي يبدأ ' || new.week, new.week
  from public.employees e
  join auth.users u on (lower(u.email) = lower(trim(e.extra ->> 'email')) or lower(u.email) = public.phone_email(e.phone))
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
      select distinct u.id, 'swap_assigned', 'تم تبديل ورديتك',
             'بدّلت الإدارة ورديتك مع ' || coalesce(req_name, '') || ' يوم ' || new.d, new.id::text
      from public.employees e
      join auth.users u on (lower(u.email) = lower(trim(e.extra ->> 'email')) or lower(u.email) = public.phone_email(e.phone))
      where e.owner_id = new.owner_id and e.id = new.colleague_emp and u.email_confirmed_at is not null;
    end if;
  end if;
  return new;
end $$;

create or replace function public.notify_penalty() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    insert into public.notifications (user_id, kind, title, body, ref)
    select distinct u.id, 'penalty', 'جزاء: ' || new.penalty,
           new.offence || ' · ' || new.d || case when new.note <> '' then ' · ' || new.note else '' end,
           new.id::text
    from public.employees e
    join auth.users u on (lower(u.email) = lower(trim(e.extra ->> 'email')) or lower(u.email) = public.phone_email(e.phone))
    where e.owner_id = new.owner_id and e.id = new.emp_id and u.email_confirmed_at is not null;
  end if;
  return new;
end $$;

revoke all on function public.my_employee() from public, anon;
grant execute on function public.my_employee() to authenticated;
