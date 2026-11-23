-- 020 · Custody (العُهد): items the company hands to an employee (phone, laptop, keys, uniform...).
-- The owner manages them directly (RLS); the employee only reads their own through my_assets().
-- Open items show in the end-of-service clearance.

create table if not exists public.emp_assets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  emp_id      text not null,
  kind        text not null default 'other' check (kind in ('phone', 'laptop', 'keys', 'uniform', 'card', 'tool', 'other')),
  name        text not null check (char_length(name) between 1 and 120),
  serial      text not null default '' check (char_length(serial) <= 120),
  value       numeric(10, 2),
  given_on    date not null default current_date,
  returned_on date,
  note        text not null default '' check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  check (returned_on is null or returned_on >= given_on)
);
create index if not exists emp_assets_emp on public.emp_assets (owner_id, emp_id);

alter table public.emp_assets enable row level security;
revoke all on public.emp_assets from anon, authenticated;
grant select, insert, update, delete on public.emp_assets to authenticated;
drop policy if exists "hr_all_assets" on public.emp_assets;
create policy "hr_all_assets" on public.emp_assets for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

drop function if exists public.my_assets();
create function public.my_assets()
returns table (id uuid, kind text, name text, serial text, given_on date, returned_on date, note text)
language sql stable security definer set search_path = public as $$
  select a.id, a.kind, a.name, a.serial, a.given_on, a.returned_on, a.note
  from public.emp_assets a
  join public.my_employee() me on me.owner_id = a.owner_id and me.emp_id = a.emp_id
  order by (a.returned_on is null) desc, a.given_on desc
$$;
revoke all on function public.my_assets() from public, anon;
grant execute on function public.my_assets() to authenticated;
