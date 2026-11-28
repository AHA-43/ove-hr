-- Employee voice: penalty objections, own IBAN, schedule availability, anonymous suggestions, lateness heads-up, wider expiry alerts.

-- ---------- IBAN checker (ISO 13616 mod-97) ----------
create or replace function public.iban_ok(p text) returns boolean
language plpgsql immutable as $$
declare s text := upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')); r int := 0; c text; v int; i int;
begin
  if s !~ '^SA\d{22}$' then return false; end if;
  s := substr(s, 5) || substr(s, 1, 4);
  for i in 1..length(s) loop
    c := substr(s, i, 1);
    v := case when c between '0' and '9' then c::int else ascii(c) - 55 end;
    r := case when v >= 10 then (r * 100 + v) % 97 else (r * 10 + v) % 97 end;
  end loop;
  return r = 1;
end $$;

-- ---------- Penalty objections ----------
create table if not exists public.penalty_objections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  penalty_id uuid not null references public.penalties(id) on delete cascade,
  emp_id text not null,
  user_id uuid not null default auth.uid(),
  body text not null check (char_length(body) between 3 and 600),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (penalty_id)
);
alter table public.penalty_objections enable row level security;
revoke all on public.penalty_objections from anon, authenticated;
grant select, update on public.penalty_objections to authenticated;
drop policy if exists own_objections on public.penalty_objections;
create policy own_objections on public.penalty_objections for select to authenticated using (user_id = auth.uid());
drop policy if exists hr_objections_read on public.penalty_objections;
create policy hr_objections_read on public.penalty_objections for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists hr_objections_decide on public.penalty_objections;
create policy hr_objections_decide on public.penalty_objections for update to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid());

create or replace function public.my_penalties2()
returns table (id uuid, d text, offence text, penalty text, amount numeric, note text, created_at timestamptz, obj_status text, obj_note text, can_object boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.d, p.offence, p.penalty, p.amount, p.note, p.created_at, o.status, o.decision_note,
         (o.id is null and p.status = 'approved' and p.created_at > now() - interval '15 days')
  from public.penalties p
  join public.my_employee() me on me.owner_id = p.owner_id and me.emp_id = p.emp_id
  left join public.penalty_objections o on o.penalty_id = p.id
  where p.status = 'approved' or o.status = 'accepted'
  order by p.d desc
$$;
revoke all on function public.my_penalties2() from public, anon;
grant execute on function public.my_penalties2() to authenticated;

create or replace function public.submit_penalty_objection(p_penalty uuid, p_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; pen record; new_id uuid; nm text;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  select * into pen from public.penalties where id = p_penalty and owner_id = me.owner_id and emp_id = me.emp_id and status = 'approved';
  if pen.id is null then raise exception 'NOT_FOUND'; end if;
  if pen.created_at < now() - interval '15 days' then raise exception 'TOO_LATE'; end if;
  if exists (select 1 from public.penalty_objections where penalty_id = p_penalty) then raise exception 'DUPLICATE'; end if;
  insert into public.penalty_objections (owner_id, penalty_id, emp_id, body) values (me.owner_id, p_penalty, me.emp_id, left(trim(p_text), 600))
  returning id into new_id;
  select name into nm from public.employees where owner_id = me.owner_id and id = me.emp_id;
  insert into public.notifications (user_id, kind, title, body, ref)
  values (me.owner_id, 'owner_req', 'اعتراض على جزاء', coalesce(nm, '') || ' · ' || pen.offence, 'obj ' || new_id);
  return new_id;
end $$;
revoke all on function public.submit_penalty_objection(uuid, text) from public, anon;
grant execute on function public.submit_penalty_objection(uuid, text) to authenticated;

-- accepting an objection cancels the penalty; either way the employee is told
create or replace function public.notify_objection_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('accepted', 'rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    if new.status = 'accepted' then update public.penalties set status = 'rejected' where id = new.penalty_id; end if;
    insert into public.notifications (user_id, kind, title, body, ref)
    values (new.user_id, 'objection_' || new.status, case new.status when 'accepted' then 'قُبل اعتراضك' else 'رُفض اعتراضك' end,
            (select p.offence from public.penalties p where p.id = new.penalty_id) || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
            new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists penalty_objections_decision on public.penalty_objections;
create trigger penalty_objections_decision before update of status on public.penalty_objections
  for each row execute function public.notify_objection_decision();

-- penalty notifications also reach phone-login accounts
create or replace function public.notify_penalty() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    insert into public.notifications (user_id, kind, title, body, ref)
    select uu.uid, 'penalty', 'جزاء: ' || new.penalty,
           new.offence || ' · ' || new.d || case when new.note <> '' then ' · ' || new.note else '' end, new.id::text
    from public.emp_user_ids(new.owner_id, new.emp_id) as uu(uid);
  end if;
  return new;
end $$;

-- ---------- Own IBAN (HR approves before it is used for pay) ----------
create table if not exists public.iban_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  emp_id text not null,
  user_id uuid not null default auth.uid(),
  iban text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.iban_requests enable row level security;
revoke all on public.iban_requests from anon, authenticated;
grant select, update on public.iban_requests to authenticated;
drop policy if exists own_iban_req on public.iban_requests;
create policy own_iban_req on public.iban_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists hr_iban_read on public.iban_requests;
create policy hr_iban_read on public.iban_requests for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists hr_iban_decide on public.iban_requests;
create policy hr_iban_decide on public.iban_requests for update to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid());

create or replace function public.my_iban() returns table (masked text, pending text)
language sql stable security definer set search_path = public as $$
  select case when coalesce(e.extra ->> 'iban', '') = '' then '' else left(e.extra ->> 'iban', 4) || ' •••• •••• •••• ' || right(e.extra ->> 'iban', 4) end,
         (select r.iban from public.iban_requests r where r.user_id = auth.uid() and r.status = 'pending' order by r.created_at desc limit 1)
  from public.my_employee() me join public.employees e on e.owner_id = me.owner_id and e.id = me.emp_id
$$;
revoke all on function public.my_iban() from public, anon;
grant execute on function public.my_iban() to authenticated;

create or replace function public.submit_iban(p_iban text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; s text := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g')); new_id uuid; nm text;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if not public.iban_ok(s) then raise exception 'BAD_IBAN'; end if;
  delete from public.iban_requests where user_id = auth.uid() and status = 'pending';
  insert into public.iban_requests (owner_id, emp_id, iban) values (me.owner_id, me.emp_id, s) returning id into new_id;
  select name into nm from public.employees where owner_id = me.owner_id and id = me.emp_id;
  insert into public.notifications (user_id, kind, title, body, ref) values (me.owner_id, 'owner_req', 'آيبان جديد للاعتماد', coalesce(nm, ''), 'iban ' || new_id);
  return new_id;
end $$;
revoke all on function public.submit_iban(text) from public, anon;
grant execute on function public.submit_iban(text) to authenticated;

create or replace function public.hr_decide_iban(p_id uuid, p_ok boolean, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  select * into r from public.iban_requests where id = p_id and owner_id = auth.uid() and status = 'pending';
  if r.id is null then raise exception 'NOT_FOUND'; end if;
  update public.iban_requests set status = case when p_ok then 'approved' else 'rejected' end, decision_note = left(coalesce(p_note, ''), 300), decided_at = now() where id = p_id;
  if p_ok then update public.employees set extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('iban', r.iban) where owner_id = r.owner_id and id = r.emp_id; end if;
  insert into public.notifications (user_id, kind, title, body, ref)
  values (r.user_id, case when p_ok then 'iban_approved' else 'iban_rejected' end, case when p_ok then 'اعتُمد آيبانك' else 'رُفض الآيبان' end,
          left(r.iban, 4) || ' •••• ' || right(r.iban, 4) || case when coalesce(p_note, '') <> '' then ' · ' || p_note else '' end, p_id::text);
end $$;
revoke all on function public.hr_decide_iban(uuid, boolean, text) from public, anon;
grant execute on function public.hr_decide_iban(uuid, boolean, text) to authenticated;

-- ---------- Schedule availability ----------
create table if not exists public.availability_prefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  emp_id text not null,
  user_id uuid not null default auth.uid(),
  week_start date not null,
  days jsonb not null default '{}'::jsonb,
  note text not null default '' check (char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);
alter table public.availability_prefs enable row level security;
revoke all on public.availability_prefs from anon, authenticated;
grant select on public.availability_prefs to authenticated;
drop policy if exists own_avail on public.availability_prefs;
create policy own_avail on public.availability_prefs for select to authenticated using (user_id = auth.uid());
drop policy if exists hr_avail on public.availability_prefs;
create policy hr_avail on public.availability_prefs for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.submit_availability(p_week date, p_days jsonb, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare me record; today date := (now() at time zone 'Asia/Riyadh')::date; k text;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if extract(dow from p_week) <> 0 then raise exception 'BAD_DATE'; end if;
  if p_week < today - 7 or p_week > today + 35 then raise exception 'BAD_DATE'; end if;
  for k in select jsonb_object_keys(coalesce(p_days, '{}'::jsonb)) loop
    if k !~ '^[0-6]$' or (p_days ->> k) not in ('ok', 'no', 'am', 'pm') then raise exception 'BAD_DAYS'; end if;
  end loop;
  insert into public.availability_prefs (owner_id, emp_id, week_start, days, note)
  values (me.owner_id, me.emp_id, p_week, coalesce(p_days, '{}'::jsonb), left(coalesce(p_note, ''), 300))
  on conflict (user_id, week_start) do update set days = excluded.days, note = excluded.note, updated_at = now();
end $$;
revoke all on function public.submit_availability(date, jsonb, text) from public, anon;
grant execute on function public.submit_availability(date, jsonb, text) to authenticated;

-- ---------- Anonymous suggestion box ----------
-- A suggestion row has NO user id and only a date (no time). The per-day limit lives in a separate table that nobody can read.
create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  body text not null check (char_length(body) between 5 and 1000),
  topic text not null default 'other' check (topic in ('work', 'schedule', 'pay', 'branch', 'other')),
  d date not null default ((now() at time zone 'Asia/Riyadh')::date),
  is_read boolean not null default false
);
alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
grant select, update, delete on public.suggestions to authenticated;
drop policy if exists hr_suggestions on public.suggestions;
create policy hr_suggestions on public.suggestions for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid());
create table if not exists public.suggestion_limits (user_id uuid not null, d date not null, n int not null default 0, primary key (user_id, d));
alter table public.suggestion_limits enable row level security;
revoke all on public.suggestion_limits from anon, authenticated;

create or replace function public.submit_suggestion(p_body text, p_topic text default 'other') returns void
language plpgsql security definer set search_path = public as $$
declare me record; today date := (now() at time zone 'Asia/Riyadh')::date; used int;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  insert into public.suggestion_limits (user_id, d, n) values (auth.uid(), today, 1)
  on conflict (user_id, d) do update set n = public.suggestion_limits.n + 1 returning n into used;
  if used > 3 then raise exception 'RATE_LIMIT'; end if;
  insert into public.suggestions (owner_id, body, topic) values (me.owner_id, left(trim(p_body), 1000), case when p_topic in ('work', 'schedule', 'pay', 'branch', 'other') then p_topic else 'other' end);
  delete from public.suggestion_limits where d < today - 3;
end $$;
revoke all on function public.submit_suggestion(text, text) from public, anon;
grant execute on function public.submit_suggestion(text, text) to authenticated;

-- ---------- Friendly lateness heads-up (3 and 5 late days in the month) ----------
create or replace function public.nudge_lateness() returns int
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; v_m text := to_char(v_today, 'YYYY-MM'); n int := 0; c int; r record;
begin
  for r in
    select x.owner_id, x.emp_id, count(*) filter (where x.late > x.grace and x.late < 360) as late_days
    from (
      select e.owner_id, e.id as emp_id,
             coalesce(nullif(e.grace_minutes, '')::int, 15) as grace,
             (substr(a.punches[1], 12, 2)::int * 60 + substr(a.punches[1], 15, 2)::int) -
             (split_part(coalesce(ro.cell ->> 'in', e.dow -> (extract(dow from a.d::date)::int)::text ->> 'in', e.shift_in), ':', 1)::int * 60 +
              split_part(coalesce(ro.cell ->> 'in', e.dow -> (extract(dow from a.d::date)::int)::text ->> 'in', e.shift_in), ':', 2)::int) as late
      from public.attendance a
      join public.employees e on e.owner_id = a.owner_id and e.id = a.emp_id
      join public.hr_owners h on h.user_id = e.owner_id
      left join public.roster ro on ro.owner_id = a.owner_id and ro.emp_id = a.emp_id and ro.d = a.d and ro.cell ->> 't' = 'shift'
      where left(a.d::text, 7) = v_m and coalesce(e.status, 'active') <> 'inactive'
        and array_length(a.punches, 1) >= 1
        and coalesce(ro.cell ->> 'in', e.dow -> (extract(dow from a.d::date)::int)::text ->> 'in', e.shift_in) ~ '^\d{1,2}:\d{2}$'
    ) x
    group by x.owner_id, x.emp_id
  loop
    if r.late_days >= 3 then
      insert into public.notifications (user_id, kind, title, body, ref)
      select uu.uid, 'late_warning', 'تنبيه بلطف', r.late_days::text, 'late ' || v_m || ' ' || (case when r.late_days >= 5 then 5 else 3 end)
      from public.emp_user_ids(r.owner_id, r.emp_id) as uu(uid)
      where not exists (select 1 from public.notifications y where y.user_id = uu.uid and y.kind = 'late_warning'
                        and y.ref = 'late ' || v_m || ' ' || (case when r.late_days >= 5 then 5 else 3 end));
      get diagnostics c = row_count; n := n + c;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.nudge_lateness() from public, anon, authenticated;

create or replace function public.celebrations_hook(p_secret text) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  return public.celebrations() + public.nudge_lateness();
end $$;

-- ---------- Expiry alerts to the employee: iqama, health card, work permit, contract, national ID (30 and 7 days before) ----------
create or replace function public.remind_docs() returns integer
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; n int;
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'doc_expiry', 'مستند ينتهي قريباً', x.label || ' · ينتهي ' || x.d_end || ' · ' || x.days || ' يوم', x.label || ' ' || x.d_end || ' ' || x.days
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  cross join lateral (values ('الإقامة', e.iq_end), ('الشهادة الصحية', e.hc_end), ('رخصة العمل', e.extra ->> 'workPermitEnd'),
                             ('العقد', e.end_date), ('الهوية الوطنية', e.extra ->> 'nationalIdEnd')) as v(label, d_end)
  cross join lateral (select v.label, v.d_end, case when v.d_end ~ '^\d{4}-\d{2}-\d{2}$' then v.d_end::date - v_today end as days) x
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive'
    and v.d_end ~ '^\d{4}-\d{2}-\d{2}$'
    and x.days in (30, 7)
    and (
      (v.label in ('الإقامة', 'الشهادة الصحية') and coalesce(e.cat, '') = 'موظف فرع' and coalesce(e.nationality, '') <> 'سعودي')
      or (v.label = 'رخصة العمل' and coalesce(e.nationality, '') <> 'سعودي')
      or v.label = 'العقد'
      or (v.label = 'الهوية الوطنية' and coalesce(e.nationality, '') = 'سعودي')
    )
    and not exists (select 1 from public.notifications y where y.user_id = uu.uid and y.kind = 'doc_expiry' and y.ref = x.label || ' ' || x.d_end || ' ' || x.days);
  get diagnostics n = row_count;
  return n;
end $$;
