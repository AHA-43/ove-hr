create table if not exists public.penalties (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  emp_id      text not null,
  month       text not null,
  d           text not null,
  item        int  not null,
  step        int  not null,
  code        text not null,
  offence     text not null default '',
  penalty     text not null default '',
  amount      numeric(10,2) not null default 0,
  status      text not null default 'approved' check (status in ('approved','rejected')),
  note        text not null default '' check (char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  unique (owner_id, emp_id, d, item)
);
create index if not exists penalties_owner_month_idx on public.penalties (owner_id, month);

alter table public.penalties enable row level security;
revoke all on public.penalties from anon, authenticated;
grant select, insert, update, delete on public.penalties to authenticated;

drop policy if exists "hr_manage_penalties" on public.penalties;
create policy "hr_manage_penalties" on public.penalties
  for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.my_penalties()
returns table (id uuid, d text, offence text, penalty text, amount numeric, note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.d, p.offence, p.penalty, p.amount, p.note, p.created_at
  from public.penalties p
  join public.my_employee() me on me.owner_id = p.owner_id and me.emp_id = p.emp_id
  where p.status = 'approved'
  order by p.d desc
$$;

create or replace function public.notify_penalty() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    insert into public.notifications (user_id, kind, title, body, ref)
    select u.id, 'penalty', 'جزاء: ' || new.penalty,
           new.offence || ' · ' || new.d || case when new.note <> '' then ' · ' || new.note else '' end,
           new.id::text
    from public.employees e
    join auth.users u on lower(u.email) = lower(trim(e.extra ->> 'email'))
    where e.owner_id = new.owner_id and e.id = new.emp_id and u.email_confirmed_at is not null;
  end if;
  return new;
end $$;

drop trigger if exists penalties_notify on public.penalties;
create trigger penalties_notify
  after insert or update of status on public.penalties
  for each row execute function public.notify_penalty();

revoke all on function public.my_penalties() from public, anon;
revoke all on function public.notify_penalty() from public, anon, authenticated;
grant execute on function public.my_penalties() to authenticated;
