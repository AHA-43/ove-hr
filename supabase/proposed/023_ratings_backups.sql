-- 023 · Monthly performance rating (1–5) + weekly automatic backups.

-- ---------- Ratings ----------
create table if not exists public.emp_ratings (
  owner_id   uuid not null default auth.uid(),
  emp_id     text not null,
  month      text not null check (month ~ '^\d{4}-\d{2}$'),
  score      smallint not null check (score between 1 and 5),
  note       text not null default '' check (char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (owner_id, emp_id, month)
);
alter table public.emp_ratings enable row level security;
revoke all on public.emp_ratings from anon, authenticated;
grant select, insert, update, delete on public.emp_ratings to authenticated;
drop policy if exists "hr_all_ratings" on public.emp_ratings;
create policy "hr_all_ratings" on public.emp_ratings for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

-- ---------- Backups ----------
-- One row per owner per week: a JSON copy of every HR table. The last 8 are kept.
create table if not exists public.hr_backups (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null,
  taken_at   timestamptz not null default now(),
  kind       text not null default 'weekly' check (kind in ('weekly', 'manual')),
  size_bytes int not null default 0,
  data       jsonb not null
);
create index if not exists hr_backups_owner on public.hr_backups (owner_id, taken_at desc);
alter table public.hr_backups enable row level security;
revoke all on public.hr_backups from anon, authenticated;
grant select, delete on public.hr_backups to authenticated;
drop policy if exists "hr_read_backups" on public.hr_backups;
create policy "hr_read_backups" on public.hr_backups for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "hr_delete_backups" on public.hr_backups;
create policy "hr_delete_backups" on public.hr_backups for delete to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.hr_backup_snapshot(p_owner uuid, p_kind text default 'weekly')
returns uuid
language plpgsql security definer set search_path = public as $$
declare v jsonb := '{}'::jsonb; t text; part jsonb; new_id uuid;
begin
  foreach t in array array[
    'employees','attendance','roster','overrides','leaves','aliases','att_months','closed_months','schedule_pubs','settings',
    'leave_requests','advance_requests','shift_swaps','permission_requests','letter_requests','penalties',
    'payroll_runs','payslips','emp_documents','emp_assets','announcements','emp_ratings'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.owner_id = $1', t) into part using p_owner;
      v := v || jsonb_build_object(t, part);
    end if;
  end loop;
  insert into public.hr_backups (owner_id, kind, size_bytes, data)
  values (p_owner, case when p_kind = 'manual' then 'manual' else 'weekly' end, octet_length(v::text), v)
  returning id into new_id;
  delete from public.hr_backups where owner_id = p_owner and id not in
    (select id from public.hr_backups where owner_id = p_owner order by taken_at desc limit 8);
  return new_id;
end $$;
revoke all on function public.hr_backup_snapshot(uuid, text) from public, anon, authenticated;

-- Owner presses "backup now" in the admin site.
create or replace function public.hr_backup_now()
returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  return public.hr_backup_snapshot(auth.uid(), 'manual');
end $$;
revoke all on function public.hr_backup_now() from public, anon;
grant execute on function public.hr_backup_now() to authenticated;

-- Weekly, from the ove-hr worker cron (anon key + shared secret, same as the reminders).
create or replace function public.backup_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
declare o uuid; n int := 0;
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  for o in select user_id from public.hr_owners loop
    perform public.hr_backup_snapshot(o, 'weekly');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.backup_hook(text) from public;
grant execute on function public.backup_hook(text) to anon, authenticated;
