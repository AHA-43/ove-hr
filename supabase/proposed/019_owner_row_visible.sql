-- 019 · Fix: RLS policies check "exists (select 1 from hr_owners where user_id = auth.uid())", but 003 revoked
-- every privilege on hr_owners from authenticated, so those checks raised "permission denied" for the owner too
-- (invite codes, payslips, documents, announcements, permissions, letters, penalties).
-- Each signed-in user may now read only their own row, which is exactly what the checks need.
alter table public.hr_owners enable row level security;
drop policy if exists "read_own_owner_row" on public.hr_owners;
create policy "read_own_owner_row" on public.hr_owners for select to authenticated using (user_id = auth.uid());
grant select on public.hr_owners to authenticated;
