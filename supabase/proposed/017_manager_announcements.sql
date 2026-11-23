-- 017 · Branch manager: opinion on pending leave / swap requests, and announcements.

alter table public.leave_requests
  add column if not exists mgr_opinion text check (mgr_opinion in ('support', 'oppose', 'neutral')),
  add column if not exists mgr_note text not null default '' check (char_length(mgr_note) <= 300),
  add column if not exists mgr_name text not null default '',
  add column if not exists mgr_at timestamptz;
alter table public.shift_swaps
  add column if not exists mgr_opinion text check (mgr_opinion in ('support', 'oppose', 'neutral')),
  add column if not exists mgr_note text not null default '' check (char_length(mgr_note) <= 300),
  add column if not exists mgr_name text not null default '',
  add column if not exists mgr_at timestamptz;

-- Pending requests of the manager's team (same employees as mgr_team), newest first.
drop function if exists public.mgr_requests();
create function public.mgr_requests()
returns table (
  kind text, id uuid, emp_id text, name text, branch text, type text, from_d date, to_d date, d date,
  colleague text, note text, created_at timestamptz, mgr_opinion text, mgr_note text
)
language sql stable security definer set search_path = public as $$
  with me as (select * from public.my_employee()), team as (select * from public.mgr_team())
  select 'leave', r.id, r.emp_id, t.name, t.branch, r.type, r.from_d, r.to_d, null::date, null::text, r.reason,
         r.created_at, r.mgr_opinion, r.mgr_note
  from public.leave_requests r join me on me.owner_id = r.owner_id join team t on t.emp_id = r.emp_id
  where r.status = 'pending' and r.emp_id <> me.emp_id
  union all
  select 'swap', s.id, s.requester_emp, t.name, t.branch, null, null, null, s.d, c.name, s.note,
         s.created_at, s.mgr_opinion, s.mgr_note
  from public.shift_swaps s join me on me.owner_id = s.owner_id join team t on t.emp_id = s.requester_emp
  left join public.employees c on c.owner_id = s.owner_id and c.id = s.colleague_emp
  where s.status = 'pending' and s.requester_emp <> me.emp_id
  order by created_at desc
$$;

create or replace function public.mgr_review(p_kind text, p_id uuid, p_opinion text, p_note text default '')
returns void
language plpgsql security definer set search_path = public as $$
declare me record; v_name text; n int;
begin
  if not public.is_branch_manager() then raise exception 'NOT_MANAGER'; end if;
  if p_opinion not in ('support', 'oppose', 'neutral') then raise exception 'BAD_OPINION'; end if;
  select * into me from public.my_employee();
  select e.name into v_name from public.employees e where e.owner_id = me.owner_id and e.id = me.emp_id;
  if p_kind = 'leave' then
    update public.leave_requests r
       set mgr_opinion = p_opinion, mgr_note = left(coalesce(p_note, ''), 300), mgr_name = coalesce(v_name, ''), mgr_at = now()
     where r.id = p_id and r.owner_id = me.owner_id and r.status = 'pending' and r.emp_id <> me.emp_id
       and r.emp_id in (select t.emp_id from public.mgr_team() t);
  elsif p_kind = 'swap' then
    update public.shift_swaps s
       set mgr_opinion = p_opinion, mgr_note = left(coalesce(p_note, ''), 300), mgr_name = coalesce(v_name, ''), mgr_at = now()
     where s.id = p_id and s.owner_id = me.owner_id and s.status = 'pending' and s.requester_emp <> me.emp_id
       and s.requester_emp in (select t.emp_id from public.mgr_team() t);
  else
    raise exception 'BAD_KIND';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'NOT_FOUND'; end if;
end $$;

create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  branch      text not null default '',          -- '' = every branch
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 1000),
  author      text not null default '',
  author_kind text not null default 'hr' check (author_kind in ('hr', 'manager')),
  author_emp  text,
  pinned      boolean not null default false,
  expires_on  date,
  created_at  timestamptz not null default now()
);
create index if not exists announcements_owner_idx on public.announcements (owner_id, created_at desc);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select, insert, update, delete on public.announcements to authenticated;
drop policy if exists "hr_manage_announcements" on public.announcements;
create policy "hr_manage_announcements" on public.announcements for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

-- What an employee sees: their branch + company-wide, not expired.
create or replace function public.my_announcements()
returns table (id uuid, branch text, title text, body text, author text, author_kind text, pinned boolean,
               created_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.branch, a.title, a.body, a.author, a.author_kind, a.pinned, a.created_at, a.author_emp = me.emp_id
  from public.announcements a
  join public.my_employee() me on me.owner_id = a.owner_id
  join public.employees e on e.owner_id = me.owner_id and e.id = me.emp_id
  where (a.branch = '' or a.branch = coalesce(e.branch, '') or public.is_branch_manager())
    and (a.expires_on is null or a.expires_on >= current_date)
  order by a.pinned desc, a.created_at desc
  limit 30
$$;

create or replace function public.mgr_post_announcement(p_branch text, p_title text, p_body text, p_days int default 7)
returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; v_name text; new_id uuid;
begin
  if not public.is_branch_manager() then raise exception 'NOT_MANAGER'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'EMPTY'; end if;
  select * into me from public.my_employee();
  select e.name into v_name from public.employees e where e.owner_id = me.owner_id and e.id = me.emp_id;
  if (select count(*) from public.announcements a
      where a.owner_id = me.owner_id and a.author_emp = me.emp_id and a.created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.announcements (owner_id, branch, title, body, author, author_kind, author_emp, expires_on)
  values (me.owner_id, coalesce(p_branch, ''), left(trim(p_title), 120), left(coalesce(p_body, ''), 1000),
          coalesce(v_name, ''), 'manager', me.emp_id,
          current_date + least(greatest(coalesce(p_days, 7), 1), 60))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.mgr_delete_announcement(p_id uuid)
returns void
language sql security definer set search_path = public as $$
  delete from public.announcements a using public.my_employee() me
  where a.id = p_id and a.owner_id = me.owner_id and a.author_emp = me.emp_id and public.is_branch_manager()
$$;

-- Everyone the announcement is for gets a notification (and a push when enabled).
create or replace function public.notify_announcement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct u, 'announcement', new.title, left(coalesce(nullif(new.body, ''), new.author), 140), new.id::text
  from public.employees e
  cross join lateral public.emp_user_ids(e.owner_id, e.id) u
  where e.owner_id = new.owner_id
    and coalesce(e.status, 'active') <> 'inactive'
    and (new.branch = '' or e.branch = new.branch)
    and (new.author_emp is null or e.id <> new.author_emp);
  return null;
end $$;
drop trigger if exists announcements_notify on public.announcements;
create trigger announcements_notify after insert on public.announcements for each row execute function public.notify_announcement();

revoke all on function public.mgr_requests() from public, anon;
revoke all on function public.mgr_review(text, uuid, text, text) from public, anon;
revoke all on function public.my_announcements() from public, anon;
revoke all on function public.mgr_post_announcement(text, text, text, int) from public, anon;
revoke all on function public.mgr_delete_announcement(uuid) from public, anon;
revoke all on function public.notify_announcement() from public, anon, authenticated;
grant execute on function public.mgr_requests() to authenticated;
grant execute on function public.mgr_review(text, uuid, text, text) to authenticated;
grant execute on function public.my_announcements() to authenticated;
grant execute on function public.mgr_post_announcement(text, text, text, int) to authenticated;
grant execute on function public.mgr_delete_announcement(uuid) to authenticated;
