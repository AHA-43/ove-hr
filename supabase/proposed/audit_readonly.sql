select 'INFO_OWNER_WITH_EMPLOYEES' as check_name, coalesce(u.email, o.owner_id::text) as item, o.n::text || ' employees' as detail
from (select owner_id, count(*) n from public.employees group by owner_id) o
left join auth.users u on u.id = o.owner_id
union all
select 'INFO_HR_OWNER_ALLOWED', coalesce(u.email, h.user_id::text), 'employee accounts link to this owner only'
from public.hr_owners h left join auth.users u on u.id = h.user_id
union all
select 'PROBLEM_RLS_OFF', c.relname::text, 'row security is disabled'
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'PROBLEM_ANON_TABLE_ACCESS', c.relname::text, 'visitors without login hold table privileges'
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
    or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))
union all
select 'PROBLEM_ANON_FUNCTION', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', 'callable without login'
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
union all
select 'PROBLEM_EXTRA_PRIVILEGE', c.relname::text, 'logged-in users hold truncate/references/trigger'
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and (has_table_privilege('authenticated', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'references')
    or has_table_privilege('authenticated', c.oid, 'trigger'))
union all
select 'PROBLEM_DEFINER_WITHOUT_SEARCH_PATH', p.proname::text, 'security definer function without fixed search_path'
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%')
union all
select 'PROBLEM_DUPLICATE_EMAIL', lower(trim(extra ->> 'email')), count(*)::text || ' employees share this email'
from public.employees
where coalesce(trim(extra ->> 'email'), '') <> ''
group by lower(trim(extra ->> 'email')) having count(*) > 1
union all
select 'INFO_LOCKED_TABLE', c.relname::text, 'row security on, no policy: only server functions can use it'
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
order by 1, 2;
