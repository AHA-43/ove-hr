create table if not exists public.advance_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null,
  emp_id        text not null,
  user_id       uuid not null default auth.uid(),
  amount        numeric(10,2) not null check (amount > 0 and amount <= 50000),
  months        int not null default 1 check (months between 1 and 12),
  reason        text not null default '' check (char_length(reason) <= 500),
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_at    timestamptz,
  decision_note text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists advance_requests_owner_idx on public.advance_requests (owner_id, status);
create index if not exists advance_requests_user_idx on public.advance_requests (user_id, created_at desc);

alter table public.advance_requests enable row level security;
revoke all on public.advance_requests from anon, authenticated;
grant select, update on public.advance_requests to authenticated;

drop policy if exists "employee_read_own_advances" on public.advance_requests;
create policy "employee_read_own_advances" on public.advance_requests
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "hr_read_advances" on public.advance_requests;
create policy "hr_read_advances" on public.advance_requests
  for select to authenticated using (owner_id = auth.uid());
drop policy if exists "hr_decide_advances" on public.advance_requests;
create policy "hr_decide_advances" on public.advance_requests
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create or replace function public.submit_advance_request(
  p_amount numeric, p_months int default 1, p_reason text default ''
) returns uuid
language plpgsql security definer set search_path = public as $$
declare me record; new_id uuid;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 50000 then raise exception 'BAD_AMOUNT'; end if;
  if p_months is null or p_months < 1 or p_months > 12 then raise exception 'BAD_AMOUNT'; end if;
  if exists (select 1 from public.advance_requests r where r.user_id = auth.uid() and r.status = 'pending') then
    raise exception 'ADV_PENDING';
  end if;
  insert into public.advance_requests (owner_id, emp_id, user_id, amount, months, reason)
  values (me.owner_id, me.emp_id, auth.uid(), round(p_amount, 2), p_months, left(coalesce(p_reason, ''), 500))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.cancel_advance_request(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.advance_requests
  where id = p_id and user_id = auth.uid() and status = 'pending'
$$;

create or replace function public.notify_advance_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('approved','rejected') then
    new.decided_at := coalesce(new.decided_at, now());
    insert into public.notifications (user_id, kind, title, body, ref)
    values (
      new.user_id,
      'advance_' || new.status,
      case new.status when 'approved' then 'تمت الموافقة على السلفة' else 'تم رفض طلب السلفة' end,
      'سلفة ' || trim(to_char(new.amount, 'FM999999990.##')) || ' ريال · ' || new.months || ' شهر'
        || case when new.decision_note <> '' then ' · ' || new.decision_note else '' end,
      new.id::text
    );
  end if;
  return new;
end $$;

drop trigger if exists advance_requests_decision on public.advance_requests;
create trigger advance_requests_decision
  before update of status on public.advance_requests
  for each row execute function public.notify_advance_decision();

revoke all on function public.submit_advance_request(numeric, int, text) from public, anon;
revoke all on function public.cancel_advance_request(uuid) from public, anon;
revoke all on function public.notify_advance_decision() from public, anon, authenticated;
grant execute on function public.submit_advance_request(numeric, int, text), public.cancel_advance_request(uuid) to authenticated;
