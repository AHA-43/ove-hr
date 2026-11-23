-- 021 · Reminders:
--   reminder_shift – "your shift starts in about 30 minutes" (worker cron every 15 min)
--   doc_expiry     – iqama / health certificate expires in 30 or 7 days (added to the evening run)
-- Same shift rules as the app (src/lib/schedule.ts cellOf/baseShift): roster → leave → weekly rest → history → weekday → base.

create or replace function public.shift_start_on(p_owner uuid, p_emp text, p_d date)
returns text
language plpgsql stable security definer set search_path = public as $$
declare e record; r jsonb; h jsonb; v_in text; dw jsonb;
begin
  select * into e from public.employees where owner_id = p_owner and id = p_emp;
  if not found then return null; end if;
  select cell into r from public.roster where owner_id = p_owner and emp_id = p_emp and d = p_d::text;
  if r is not null then
    return case when r ->> 't' = 'shift' and coalesce(r ->> 'in', '') <> '' then r ->> 'in' end;
  end if;
  if exists (select 1 from public.leaves l where l.owner_id = p_owner and l.emp_id = p_emp and l.from_d <= p_d::text and l.to_d >= p_d::text) then
    return null;
  end if;
  if coalesce(e.rest_day, '') ~ '^[0-6]$' and e.rest_day::int = extract(dow from p_d)::int then return null; end if;
  select x into h from jsonb_array_elements(case when jsonb_typeof(e.hist) = 'array' then e.hist else '[]'::jsonb end) x
   where x ->> 'from' <= p_d::text order by x ->> 'from' desc limit 1;
  if h is not null then v_in := h ->> 'in';
  else
    dw := case when jsonb_typeof(e.dow) = 'object' then e.dow -> (extract(dow from p_d)::int)::text end;
    v_in := coalesce(nullif(dw ->> 'in', ''), e.shift_in);
  end if;
  return nullif(v_in, '');
end $$;

create or replace function public.remind_shift()
returns int
language plpgsql security definer set search_path = public as $$
declare v_now timestamp := now() at time zone 'Asia/Riyadh'; n int;
begin
  perform pg_advisory_xact_lock(hashtext('ove.remind_shift'));
  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'reminder_shift', 'دوامك يبدأ بعد نص ساعة',
         'الساعة ' || s.t_in || case when coalesce(e.branch, '') <> '' then ' · ' || e.branch else '' end,
         s.d::text || ' ' || s.t_in
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  cross join lateral (
    select dd::date as d, public.shift_start_on(e.owner_id, e.id, dd::date) as t_in
    from unnest(array[v_now::date, (v_now + interval '1 day')::date]) dd
  ) s
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive'
    and s.t_in ~ '^\d{1,2}:\d{2}$'
    and (s.d + s.t_in::time) >= v_now + interval '20 minutes'
    and (s.d + s.t_in::time) <  v_now + interval '36 minutes'
    and not exists (select 1 from public.notifications x where x.user_id = uu.uid and x.kind = 'reminder_shift' and x.ref = s.d::text || ' ' || s.t_in);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.remind_docs()
returns int
language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; n int;
begin
  insert into public.notifications (user_id, kind, title, body, ref)
  select distinct uu.uid, 'doc_expiry', 'مستند ينتهي قريباً', x.label || ' · ينتهي ' || x.d_end || ' · ' || x.days || ' يوم',
         x.label || ' ' || x.d_end || ' ' || x.days
  from public.employees e
  join public.hr_owners h on h.user_id = e.owner_id
  cross join lateral (values ('الإقامة', e.iq_end), ('الشهادة الصحية', e.hc_end)) as v(label, d_end)
  cross join lateral (select v.label, v.d_end, (v.d_end::date - v_today) as days) x
  cross join lateral public.emp_user_ids(e.owner_id, e.id) as uu(uid)
  where coalesce(e.status, 'active') <> 'inactive'
    and coalesce(e.cat, '') = 'موظف فرع' and coalesce(e.nationality, '') <> 'سعودي'
    and v.d_end ~ '^\d{4}-\d{2}-\d{2}$'
    and (v.d_end::date - v_today) in (30, 7)
    and not exists (select 1 from public.notifications y where y.user_id = uu.uid and y.kind = 'doc_expiry'
                    and y.ref = x.label || ' ' || x.d_end || ' ' || x.days);
  get diagnostics n = row_count;
  return n;
end $$;

-- Evening run (existing worker cron) now also sends document-expiry reminders.
create or replace function public.remind_tomorrow_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  return public.remind_tomorrow() + public.remind_docs();
end $$;

-- Every 15 minutes from the worker cron.
create or replace function public.remind_shift_hook(p_secret text)
returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null
     or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret' limit 1) then
    raise exception 'FORBIDDEN';
  end if;
  return public.remind_shift();
end $$;

revoke all on function public.shift_start_on(uuid, text, date) from public, anon, authenticated;
revoke all on function public.remind_shift() from public, anon, authenticated;
revoke all on function public.remind_docs() from public, anon, authenticated;
revoke all on function public.remind_shift_hook(text) from public;
grant execute on function public.remind_shift_hook(text) to anon, authenticated;
