-- 018 · Permission (late arrival / early leave) requests, salary-letter requests, and evening reminders.

-- ---------- Permission requests ----------
create table if not exists public.permission_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null,
  emp_id        text not null,
  user_id       uuid not null default auth.uid(),
  d             date not null,
  kind          text not null check (kind in ('late', 'early')),
  minutes       int not null check (minutes between 5 and 480),
  reason        text not null default '' check (char_length(reason) <= 300),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text not null default '',
  decided_at    timestamptz,
  mgr_opinion   text check (mgr_opinion in ('support', 'oppose', 'neutral')),
  mgr_note      text not null default '' check (char_length(mgr_note) <= 300),
  mgr_name      text not null default '',
  mgr_at        timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists permission_requests_owner_idx on public.permission_requests (owner_id, status);
create index if not exists permission_requests_user_idx on public.permission_requests (user_id, created_at desc);
alter table public.permission_requests enable row level security;
revoke all on public.permission_requests from anon, authenticated;
grant select, update on public.permission_requests to authenticated;
drop policy if exists "employee_read_own_permissions" on public.permission_requests;
create policy "employee_read_own_permissions" on public.permission_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists "hr_read_permissions" on public.permission_requests;
create policy "hr_read_permissions" on public.permission_requests for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "hr_decide_permissions" on public.permission_requests;
create policy "hr_decide_permissions" on public.permission_requests for update to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid());

create or replace function public.submit_permission_request(p_d date, p_kind text, p_minutes int, p_reason text default '')
returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; new_id uuid; today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_kind not in ('late', 'early') then raise exception 'BAD_KIND'; end if;
  if p_minutes is null or p_minutes < 5 or p_minutes > 480 then raise exception 'BAD_MINUTES'; end if;
  if p_d < today - 7 or p_d > today + 30 then raise exception 'BAD_DATE'; end if;
  if exists (select 1 from public.permission_requests r
             where r.user_id = auth.uid() and r.d = p_d and r.kind = p_kind and r.status <> 'rejected') then
    raise exception 'DUPLICATE';
  end if;
  if (select count(*) from public.permission_requests r where r.user_id = auth.uid() and r.status = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  insert into public.permission_requests (owner_id, emp_id, user_id, d, kind, minutes, reason)
  values (me.owner_id, me.emp_id, auth.uid(), p_d, p_kind, p_minutes, left(coalesce(p_reason, ''), 300))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.cancel_permission_request(p_id uuid)
returns void
language sql security definer set search_path = public as $$
  delete from public.permission_requests where id = p_id and user_id = auth.uid() and status = 'pending'
$$;

create or replace function public.notify_permission_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('approved', 'rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    insert into public.notifications (user_id, kind, title, body, ref)
    values (new.user_id, 'perm_' || new.status,
            case new.status when 'approved' then 'تمت الموافقة على الاستئذان' else 'تم رفض طلب الاستئذان' end,
            case new.kind when 'late' then 'تأخير' else 'خروج مبكر' end || ' · ' || new.d || ' · ' || new.minutes || ' د'
              || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
            new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists permission_requests_decision on public.permission_requests;
create trigger permission_requests_decision before update of status on public.permission_requests
  for each row execute function public.notify_permission_decision();

-- ---------- Letter requests (salary certificate / employment letter) ----------
create table if not exists public.letter_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null,
  emp_id        text not null,
  user_id       uuid not null default auth.uid(),
  kind          text not null default 'salary' check (kind in ('salary', 'employment')),
  addressee     text not null default '' check (char_length(addressee) <= 120),
  lang          text not null default 'ar' check (lang in ('ar', 'en')),
  status        text not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  doc_id        uuid references public.emp_documents (id) on delete set null,
  decision_note text not null default '',
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists letter_requests_owner_idx on public.letter_requests (owner_id, status);
alter table public.letter_requests enable row level security;
revoke all on public.letter_requests from anon, authenticated;
grant select, update on public.letter_requests to authenticated;
drop policy if exists "employee_read_own_letters" on public.letter_requests;
create policy "employee_read_own_letters" on public.letter_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists "hr_manage_letters" on public.letter_requests;
create policy "hr_manage_letters" on public.letter_requests for update to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid());
drop policy if exists "hr_read_letters" on public.letter_requests;
create policy "hr_read_letters" on public.letter_requests for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.submit_letter_request(p_kind text, p_addressee text, p_lang text default 'ar')
returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; new_id uuid;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_kind not in ('salary', 'employment') or p_lang not in ('ar', 'en') then raise exception 'BAD_KIND'; end if;
  if exists (select 1 from public.letter_requests r where r.user_id = auth.uid() and r.status = 'pending') then
    raise exception 'DUPLICATE';
  end if;
  insert into public.letter_requests (owner_id, emp_id, user_id, kind, addressee, lang)
  values (me.owner_id, me.emp_id, auth.uid(), p_kind, left(coalesce(trim(p_addressee), ''), 120), p_lang)
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.cancel_letter_request(p_id uuid)
returns void
language sql security definer set search_path = public as $$
  delete from public.letter_requests where id = p_id and user_id = auth.uid() and status = 'pending'
$$;

create or replace function public.notify_letter_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('done', 'rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    insert into public.notifications (user_id, kind, title, body, ref)
    values (new.user_id, case new.status when 'done' then 'letter_ready' else 'letter_rejected' end,
            case new.status when 'done' then 'خطابك جاهز' else 'تعذّر إصدار الخطاب' end,
            case new.kind when 'salary' then 'تعريف بالراتب' else 'تعريف بالعمل' end
              || case when new.addressee <> '' then ' · ' || new.addressee else '' end
              || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
            new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists letter_requests_decision on public.letter_requests;
create trigger letter_requests_decision before update of status on public.letter_requests
  for each row execute function public.notify_letter_decision();

-- ---------- Manager review now also covers permission requests ----------
drop function if exists public.mgr_requests();
create function public.mgr_requests()
returns table (
  kind text, id uuid, emp_id text, name text, branch text, type text, from_d date, to_d date, d date,
  colleague text, note text, created_at timestamptz, mgr_opinion text, mgr_note text, minutes int
)
language sql stable security definer set search_path = public as $$
  with me as (select * from public.my_employee()), team as (select * from public.mgr_team())
  select 'leave', r.id, r.emp_id, t.name, t.branch, r.type, r.from_d, r.to_d, null::date, null::text, r.reason,
         r.created_at, r.mgr_opinion, r.mgr_note, null::int
  from public.leave_requests r join me on me.owner_id = r.owner_id join team t on t.emp_id = r.emp_id
  where r.status = 'pending' and r.emp_id <> me.emp_id
  union all
  select 'swap', s.id, s.requester_emp, t.name, t.branch, null, null, null, s.d, c.name, s.note,
         s.created_at, s.mgr_opinion, s.mgr_note, null
  from public.shift_swaps s join me on me.owner_id = s.owner_id join team t on t.emp_id = s.requester_emp
  left join public.employees c on c.owner_id = s.owner_id and c.id = s.colleague_emp
  where s.status = 'pending' and s.requester_emp <> me.emp_id
  union all
  select 'perm', p.id, p.emp_id, t.name, t.branch, p.kind, null, null, p.d, null, p.reason,
         p.created_at, p.mgr_opinion, p.mgr_note, p.minutes
  from public.permission_requests p join me on me.owner_id = p.owner_id join team t on t.emp_id = p.emp_id
  where p.status = 'pending' and p.emp_id <> me.emp_id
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
  elsif p_kind = 'perm' then
    update public.permission_requests p
       set mgr_opinion = p_opinion, mgr_note = left(coalesce(p_note, ''), 300), mgr_name = coalesce(v_name, ''), mgr_at = now()
     where p.id = p_id and p.owner_id = me.owner_id and p.status = 'pending' and p.emp_id <> me.emp_id
       and p.emp_id in (select t.emp_id from public.mgr_team() t);
  else
    raise exception 'BAD_KIND';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'NOT_FOUND'; end if;
end $$;

-- ---------- Evening reminders: tomorrow is a day off / leave starts tomorrow ----------
-- Same priority as the app's schedule: roster entry, then recorded leave, then the weekly rest day.
create or replace function public.remind_tomorrow()
returns int
language plpgsql security definer set search_path = public as $$
declare v_d date := (now() at time zone 'Asia/Riyadh')::date + 1; n1 int; n2 int;
begin
  perform pg_advisory_xact_lock(hashtext('ove.remind_tomorrow'));

  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'reminder_off', 'بكرة يوم راحتك', 'يوم راحة ' || v_d, v_d::text
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive'
    and (
      exists (select 1 from public.roster r where r.owner_id = e.owner_id and r.emp_id = e.id and r.d::text = v_d::text and r.cell ->> 't' = 'off')
      or (
        not exists (select 1 from public.roster r where r.owner_id = e.owner_id and r.emp_id = e.id and r.d::text = v_d::text)
        and not exists (select 1 from public.leaves l where l.owner_id = e.owner_id and l.emp_id = e.id
                        and l.from_d::text <= v_d::text and l.to_d::text >= v_d::text)
        and coalesce(e.rest_day::text, '') ~ '^[0-6]$' and e.rest_day::text::int = extract(dow from v_d)::int
      )
    )
    and not exists (select 1 from public.notifications x where x.user_id = uu.uid and x.kind = 'reminder_off' and x.ref = v_d::text);
  get diagnostics n1 = row_count;

  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'reminder_leave', 'إجازتك تبدأ بكرة', l.type || ' · ' || l.from_d || ' إلى ' || l.to_d, v_d::text
  from public.leaves l
  join public.employees e on e.owner_id = l.owner_id and e.id = l.emp_id
  join public.hr_owners h on h.user_id = e.owner_id
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive' and l.from_d::text = v_d::text
    and not exists (select 1 from public.notifications x where x.user_id = uu.uid and x.kind = 'reminder_leave' and x.ref = v_d::text);
  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;

-- Called every evening by the ove-hr worker's cron trigger (anon key + shared secret).
create or replace function public.remind_tomorrow_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  return public.remind_tomorrow();
end $$;

revoke all on function public.submit_permission_request(date, text, int, text) from public, anon;
revoke all on function public.cancel_permission_request(uuid) from public, anon;
revoke all on function public.submit_letter_request(text, text, text) from public, anon;
revoke all on function public.cancel_letter_request(uuid) from public, anon;
revoke all on function public.notify_permission_decision() from public, anon, authenticated;
revoke all on function public.notify_letter_decision() from public, anon, authenticated;
revoke all on function public.remind_tomorrow() from public, anon, authenticated;
revoke all on function public.remind_tomorrow_hook(text) from public;
revoke all on function public.mgr_requests() from public, anon;
revoke all on function public.mgr_review(text, uuid, text, text) from public, anon;
grant execute on function public.submit_permission_request(date, text, int, text) to authenticated;
grant execute on function public.cancel_permission_request(uuid) to authenticated;
grant execute on function public.submit_letter_request(text, text, text) to authenticated;
grant execute on function public.cancel_letter_request(uuid) to authenticated;
grant execute on function public.remind_tomorrow_hook(text) to anon, authenticated;
grant execute on function public.mgr_requests() to authenticated;
grant execute on function public.mgr_review(text, uuid, text, text) to authenticated;
