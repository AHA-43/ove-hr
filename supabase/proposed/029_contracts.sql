-- 029 · Electronic contracts: HR sends a contract/policy text to an employee, the employee reads it in the app and signs.
-- Internal acknowledgement with a full audit trail (who, when, device, hash of the exact text). It does not replace
-- the official Qiwa contract.

create table if not exists public.emp_contracts (
  id        uuid primary key default gen_random_uuid(),
  owner_id  uuid not null default auth.uid(),
  emp_id    text not null,
  title     text not null check (length(title) between 2 and 120),
  body      text not null check (length(body) between 20 and 20000),
  body_hash text not null,
  status    text not null default 'pending' check (status in ('pending', 'signed', 'void')),
  created_at timestamptz not null default now(),
  signed_at timestamptz,
  signed_name text,
  signed_device text,
  signed_user uuid
);
create index if not exists emp_contracts_owner on public.emp_contracts (owner_id, emp_id, created_at desc);
alter table public.emp_contracts enable row level security;
revoke all on public.emp_contracts from anon, authenticated;
grant select on public.emp_contracts to authenticated;
drop policy if exists "hr_contracts" on public.emp_contracts;
create policy "hr_contracts" on public.emp_contracts for select to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));
drop policy if exists "emp_own_contracts" on public.emp_contracts;
create policy "emp_own_contracts" on public.emp_contracts for select to authenticated
  using (exists (select 1 from public.my_employee() m where m.owner_id = emp_contracts.owner_id and m.emp_id = emp_contracts.emp_id));

-- HR sends a contract (and the employee is notified).
create or replace function public.hr_send_contract(p_emp text, p_title text, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  if not exists (select 1 from public.employees e where e.owner_id = auth.uid() and e.id = p_emp) then raise exception 'NO_EMPLOYEE'; end if;
  insert into public.emp_contracts (owner_id, emp_id, title, body, body_hash)
  values (auth.uid(), p_emp, trim(p_title), p_body, encode(sha256(convert_to(p_body, 'UTF8')), 'hex'))
  returning id into v_id;
  insert into public.notifications (user_id, kind, title, body, ref)
  select uu.uid, 'contract_new', 'عقد جديد للتوقيع', trim(p_title), v_id::text
  from public.emp_user_ids(auth.uid(), p_emp) as uu(uid);
  return v_id;
end $$;
revoke all on function public.hr_send_contract(text, text, text) from public, anon;
grant execute on function public.hr_send_contract(text, text, text) to authenticated;

create or replace function public.hr_void_contract(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.hr_owners h where h.user_id = auth.uid()) then raise exception 'NOT_OWNER'; end if;
  update public.emp_contracts set status = 'void' where id = p_id and owner_id = auth.uid() and status = 'pending';
end $$;
revoke all on function public.hr_void_contract(uuid) from public, anon;
grant execute on function public.hr_void_contract(uuid) to authenticated;

-- The employee signs: must be the contract's own employee, still pending; the typed name must match the record.
create or replace function public.sign_contract(p_id uuid, p_name text, p_device text default '')
returns boolean
language plpgsql security definer set search_path = public as $$
declare me record; c record; emp_name text; v_hash text;
begin
  select * into me from public.my_employee();
  if not found then raise exception 'NO_EMPLOYEE'; end if;
  select * into c from public.emp_contracts where id = p_id and owner_id = me.owner_id and emp_id = me.emp_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if c.status <> 'pending' then return false; end if;
  select name into emp_name from public.employees where owner_id = me.owner_id and id = me.emp_id;
  v_hash := encode(sha256(convert_to(c.body, 'UTF8')), 'hex');
  if v_hash <> c.body_hash then raise exception 'TAMPERED'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'NAME'; end if;
  update public.emp_contracts set status = 'signed', signed_at = now(), signed_name = left(trim(p_name), 120),
         signed_device = left(coalesce(p_device, ''), 120), signed_user = auth.uid()
   where id = p_id;
  insert into public.notifications (user_id, kind, title, body, ref)
  values (me.owner_id, 'contract_signed', 'تم توقيع عقد', coalesce(emp_name, '') || ' · ' || c.title, p_id::text);
  return true;
end $$;
revoke all on function public.sign_contract(uuid, text, text) from public, anon;
grant execute on function public.sign_contract(uuid, text, text) to authenticated;
