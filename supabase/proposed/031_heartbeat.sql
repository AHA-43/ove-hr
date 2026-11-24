-- 031 · System heartbeat: the 15-minute worker cron stamps a row; the admin dashboard turns red when it goes quiet.
create table if not exists public.system_heartbeat (id int primary key default 1 check (id = 1), beat_at timestamptz not null default now());
alter table public.system_heartbeat enable row level security;
revoke all on public.system_heartbeat from anon, authenticated;
grant select on public.system_heartbeat to authenticated;
drop policy if exists "hr_beat" on public.system_heartbeat;
create policy "hr_beat" on public.system_heartbeat for select to authenticated using (exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
insert into public.system_heartbeat (id) values (1) on conflict (id) do nothing;

create or replace function public.remind_shift_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  n := public.remind_shift() + public.remind_absent();
  insert into public.system_heartbeat (id, beat_at) values (1, now()) on conflict (id) do update set beat_at = now();
  return n;
end $$;
revoke all on function public.remind_shift_hook(text) from public;
grant execute on function public.remind_shift_hook(text) to anon, authenticated;
