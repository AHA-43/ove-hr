-- 034 · "Other" request: any request that has no form of its own (title + details). Owner sees it in the inbox,
--       approves or rejects with a note, and the employee is notified.

create table if not exists public.other_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null,
  emp_id        text not null,
  user_id       uuid not null,
  title         text not null check (length(title) between 3 and 80),
  details       text not null default '' check (length(details) <= 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text not null default '',
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists other_requests_owner on public.other_requests (owner_id, status, created_at desc);
alter table public.other_requests enable row level security;
revoke all on public.other_requests from anon, authenticated;
grant select on public.other_requests to authenticated;
drop policy if exists "hr_other_req" on public.other_requests;
create policy "hr_other_req" on public.other_requests for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "emp_own_other_req" on public.other_requests;
create policy "emp_own_other_req" on public.other_requests for select to authenticated
  using (exists (select 1 from public.my_employee() m where m.owner_id = other_requests.owner_id and m.emp_id = other_requests.emp_id));

create or replace function public.submit_other_request(p_title text, p_details text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare me record; v_id uuid;
begin
  select * into me from public.my_employee();
  if not found then raise exception 'NOT_LINKED'; end if;
  if length(trim(coalesce(p_title, ''))) < 3 then raise exception 'REASON'; end if;
  if length(coalesce(p_title, '')) > 80 or length(coalesce(p_details, '')) > 1000 then raise exception 'TOO_LONG'; end if;
  if (select count(*) from public.other_requests where owner_id = me.owner_id and emp_id = me.emp_id and status = 'pending') >= 3 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  insert into public.other_requests (owner_id, emp_id, user_id, title, details)
  values (me.owner_id, me.emp_id, auth.uid(), trim(p_title), trim(coalesce(p_details, '')))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.submit_other_request(text, text) from public, anon;
grant execute on function public.submit_other_request(text, text) to authenticated;

create or replace function public.cancel_other_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me record;
begin
  select * into me from public.my_employee();
  if not found then raise exception 'NOT_LINKED'; end if;
  delete from public.other_requests where id = p_id and owner_id = me.owner_id and emp_id = me.emp_id and status = 'pending';
end $$;
revoke all on function public.cancel_other_request(uuid) from public, anon;
grant execute on function public.cancel_other_request(uuid) to authenticated;

create or replace function public.hr_decide_other_request(p_id uuid, p_ok boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  select * into r from public.other_requests where id = p_id and owner_id = auth.uid() and status = 'pending' for update;
  if not found then return; end if;
  update public.other_requests set status = case when p_ok then 'approved' else 'rejected' end,
         decision_note = left(coalesce(p_note, ''), 300), decided_at = now() where id = p_id;
  insert into public.notifications (user_id, kind, title, body, ref)
  select uu.uid, case when p_ok then 'other_approved' else 'other_rejected' end,
         case when p_ok then 'تمت الموافقة على طلبك' else 'تم الرد على طلبك' end,
         left(r.title, 80) || case when coalesce(p_note, '') <> '' then ' · ' || left(p_note, 200) else '' end, p_id::text
  from public.emp_user_ids(r.owner_id, r.emp_id) as uu(uid);
end $$;
revoke all on function public.hr_decide_other_request(uuid, boolean, text) from public, anon;
grant execute on function public.hr_decide_other_request(uuid, boolean, text) to authenticated;

-- Owner alert for a new "other" request (same trigger function as the other request types).
create or replace function public.notify_owner_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); v_emp text; v_name text; v_what text;
begin
  if coalesce(j ->> 'status', 'pending') <> 'pending' then return null; end if;
  v_emp := coalesce(j ->> 'emp_id', j ->> 'requester_emp');
  select name into v_name from public.employees where owner_id = new.owner_id and id = v_emp;
  v_what := case tg_table_name
    when 'leave_requests' then 'إجازة ' || coalesce(j ->> 'type', '') || ' · ' || (j ->> 'from_d') || ' إلى ' || (j ->> 'to_d')
    when 'advance_requests' then 'سلفة ' || (j ->> 'amount') || ' ريال · ' || (j ->> 'months') || ' شهر'
    when 'permission_requests' then 'استئذان · ' || (j ->> 'd') || ' · ' || coalesce(j ->> 'minutes', '') || ' د'
    when 'letter_requests' then 'طلب خطاب'
    when 'shift_swaps' then 'تبديل دوام · ' || (j ->> 'd')
    when 'punch_requests' then 'بصمة يدوية · ' || (j ->> 'd') || ' ' || (j ->> 't')
    when 'other_requests' then 'طلب آخر · ' || left(coalesce(j ->> 'title', ''), 80)
    else tg_table_name end;
  insert into public.notifications (user_id, kind, title, body, ref)
  values (new.owner_id, 'owner_req', 'طلب جديد · ' || coalesce(v_name, v_emp, ''), coalesce(v_what, ''), tg_table_name || ':' || (j ->> 'id'));
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.notify_owner_request() from public, anon, authenticated;
drop trigger if exists owner_req_notify on public.other_requests;
create trigger owner_req_notify after insert on public.other_requests for each row execute function public.notify_owner_request();
