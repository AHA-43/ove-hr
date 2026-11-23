-- 016 · Employee documents archive
-- Files live in the private bucket 'emp-docs' under {owner_id}/{emp_id}/{file}.
-- HR (the owner) manages everything; an employee can read their own folder and upload into it.
-- Employee uploads are 'pending' until HR approves them; approving a health certificate / iqama
-- also updates the employee record (done by the admin app through its normal save).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('emp-docs', 'emp-docs', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "emp_docs_hr_all" on storage.objects;
create policy "emp_docs_hr_all" on storage.objects for all to authenticated
  using (bucket_id = 'emp-docs' and (storage.foldername(name))[1] = auth.uid()::text
         and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (bucket_id = 'emp-docs' and (storage.foldername(name))[1] = auth.uid()::text
              and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

drop policy if exists "emp_docs_employee_read" on storage.objects;
create policy "emp_docs_employee_read" on storage.objects for select to authenticated
  using (bucket_id = 'emp-docs' and exists (
    select 1 from public.my_employee() me
    where (storage.foldername(name))[1] = me.owner_id::text and (storage.foldername(name))[2] = me.emp_id));

drop policy if exists "emp_docs_employee_upload" on storage.objects;
create policy "emp_docs_employee_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'emp-docs' and exists (
    select 1 from public.my_employee() me
    where (storage.foldername(name))[1] = me.owner_id::text and (storage.foldername(name))[2] = me.emp_id));

create table if not exists public.emp_documents (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  emp_id      text not null,
  kind        text not null check (kind in ('iqama', 'passport', 'contract', 'health', 'letter', 'other')),
  path        text not null unique,
  file_name   text not null default '' check (char_length(file_name) <= 200),
  mime        text not null default '',
  size        int not null default 0,
  doc_no      text not null default '' check (char_length(doc_no) <= 60),
  expires_on  text not null default '' check (expires_on = '' or expires_on ~ '^\d{4}-\d{2}-\d{2}$'),
  status      text not null default 'approved' check (status in ('approved', 'pending', 'rejected')),
  source      text not null default 'hr' check (source in ('hr', 'employee')),
  note        text not null default '' check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists emp_documents_owner_idx on public.emp_documents (owner_id, emp_id, created_at desc);
create index if not exists emp_documents_pending_idx on public.emp_documents (owner_id, status) where status = 'pending';

alter table public.emp_documents enable row level security;
revoke all on public.emp_documents from anon, authenticated;
grant select, insert, update, delete on public.emp_documents to authenticated;
drop policy if exists "hr_manage_documents" on public.emp_documents;
create policy "hr_manage_documents" on public.emp_documents for all to authenticated
  using (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.hr_owners h where h.user_id = auth.uid()));

create or replace function public.my_documents()
returns table (id uuid, kind text, path text, file_name text, mime text, size int, doc_no text,
               expires_on text, status text, source text, note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.kind, d.path, d.file_name, d.mime, d.size, d.doc_no, d.expires_on, d.status, d.source, d.note, d.created_at
  from public.emp_documents d
  join public.my_employee() me on me.owner_id = d.owner_id and me.emp_id = d.emp_id
  order by d.created_at desc
$$;

-- Folder the app uploads into: '{owner_id}/{emp_id}/'.
create or replace function public.my_doc_folder()
returns text
language sql stable security definer set search_path = public as $$
  select me.owner_id::text || '/' || me.emp_id || '/' from public.my_employee() me
$$;

-- The app uploads the file into the employee's own folder first, then registers it here.
create or replace function public.submit_document(p_kind text, p_path text, p_file_name text, p_mime text, p_size int,
                                                  p_doc_no text default '', p_expires_on text default '')
returns uuid
language plpgsql security definer set search_path = public, storage as $$
declare me record; new_id uuid;
begin
  select * into me from public.my_employee();
  if me.emp_id is null then raise exception 'NOT_LINKED'; end if;
  if p_kind not in ('iqama', 'passport', 'contract', 'health', 'other') then raise exception 'BAD_KIND'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> me.owner_id::text or split_part(p_path, '/', 2) <> me.emp_id
     or p_path like '%..%' then
    raise exception 'BAD_PATH';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'emp-docs' and o.name = p_path) then raise exception 'NO_FILE'; end if;
  if coalesce(p_expires_on, '') <> '' and p_expires_on !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'BAD_DATE'; end if;
  if (select count(*) from public.emp_documents d
      where d.owner_id = me.owner_id and d.emp_id = me.emp_id and d.status = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  insert into public.emp_documents (owner_id, emp_id, kind, path, file_name, mime, size, doc_no, expires_on, status, source)
  values (me.owner_id, me.emp_id, p_kind, p_path, left(coalesce(p_file_name, ''), 200), left(coalesce(p_mime, ''), 80),
          greatest(coalesce(p_size, 0), 0), left(coalesce(p_doc_no, ''), 60), coalesce(p_expires_on, ''), 'pending', 'employee')
  returning id into new_id;
  return new_id;
end $$;

-- Employee may withdraw an upload that is still pending: the app removes the file through the
-- Storage API first (allowed by the policy below while the row is pending), then deletes the row.
create or replace function public.is_my_pending_upload(p_path text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.emp_documents d join public.my_employee() me on me.owner_id = d.owner_id and me.emp_id = d.emp_id
    where d.path = p_path and d.status = 'pending' and d.source = 'employee')
$$;

drop policy if exists "emp_docs_employee_delete_pending" on storage.objects;
create policy "emp_docs_employee_delete_pending" on storage.objects for delete to authenticated
  using (bucket_id = 'emp-docs' and public.is_my_pending_upload(name));

create or replace function public.cancel_document(p_id uuid)
returns void
language sql security definer set search_path = public as $$
  delete from public.emp_documents d
  using public.my_employee() me
  where d.id = p_id and d.owner_id = me.owner_id and d.emp_id = me.emp_id and d.status = 'pending' and d.source = 'employee'
$$;

create or replace function public.notify_document_decision() returns trigger
language plpgsql security definer set search_path = public as $$
declare label text;
begin
  if new.source = 'employee' and old.status = 'pending' and new.status in ('approved', 'rejected') then
    label := case new.kind when 'health' then 'الشهادة الصحية' when 'iqama' then 'الإقامة' when 'passport' then 'جواز السفر'
                           when 'contract' then 'العقد' else 'مستند' end;
    insert into public.notifications (user_id, kind, title, body, ref)
    select u, 'doc_' || new.status,
           case new.status when 'approved' then 'تم اعتماد المستند' else 'لم يُعتمد المستند' end,
           label || case when new.note <> '' then ' · ' || new.note else '' end,
           new.id::text
    from public.emp_user_ids(new.owner_id, new.emp_id) u;
  end if;
  return null;
end $$;
drop trigger if exists emp_documents_notify on public.emp_documents;
create trigger emp_documents_notify after update of status on public.emp_documents
  for each row execute function public.notify_document_decision();

revoke all on function public.my_documents() from public, anon;
revoke all on function public.my_doc_folder() from public, anon;
grant execute on function public.my_doc_folder() to authenticated;
revoke all on function public.submit_document(text, text, text, text, int, text, text) from public, anon;
revoke all on function public.cancel_document(uuid) from public, anon;
revoke all on function public.is_my_pending_upload(text) from public, anon;
grant execute on function public.is_my_pending_upload(text) to authenticated;
revoke all on function public.notify_document_decision() from public, anon, authenticated;
grant execute on function public.my_documents() to authenticated;
grant execute on function public.submit_document(text, text, text, text, int, text, text) to authenticated;
grant execute on function public.cancel_document(uuid) to authenticated;
