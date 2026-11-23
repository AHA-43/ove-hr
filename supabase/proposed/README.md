# SQL for the employee app (run in the Lovable SQL editor, in order, once each)

| File | What it does | Status |
|---|---|---|
| 001_employee_app.sql | leave requests, notifications, push tokens, employee functions | applied |
| 002_documents_attendance_swaps.sql | document dates, own attendance, shift swaps (use a comment-free copy in the editor) | applied |
| 003_security_hardening.sql | only the HR owner account can link employees; closes the fake-owner hole; tighter table privileges; request caps | **run next** |
| 004_penalties_policy.sql | stores the disciplinary penalties policy (Arabic + English); only linked employees can read it | run after 003 |
| 005_penalties_bengali.sql | Bengali wording of the policy (separate row; the app falls back to English if missing) | run after 004 |
| 006_penalties_nepali.sql | Nepali wording of the policy (same) | run after 004 |
| 007–012 | own IDs, salary advances, branch manager, penalties, phone sign-up, manager docs | applied |
| 013_web_push.sql | Web Push: subscriptions, test push, trigger that forwards each notification to the worker (pg_net); shared secret in Vault `push_hook_secret` | applied |
| 014_accounts_leave_balance.sql | HR view of who signed up; automatic annual-leave balance (accrual, 30 days from year 5, opening balance) | applied |
| 015_payslips.sql | payroll runs + payslips (HR closes a month atomically), employee sees only their own | applied |
| 016_documents.sql | private `emp-docs` bucket with folder policies, documents table, employee uploads pending HR review | applied |
| 017_manager_announcements.sql | manager opinion on leave/swap requests; announcements with notifications | applied |
| audit_readonly.sql | read-only security check; no row starting with PROBLEM_ means clean | run last |

## Web Push (013)
- The worker (`mobile/worker/`) is deployed with the web app (`npm run deploy:web`). It needs three secrets
  (`wrangler secret put` / `secret bulk`, never in the repo): `PUSH_HOOK_SECRET` (same value as the Vault secret
  `push_hook_secret`), `VAPID_PRIVATE_JWK` (private half of the key whose public half is `VAPID_PUBLIC` in
  `wrangler.jsonc` and `src/lib/webpush.ts`), `SUPABASE_ANON_KEY`.
- Rotating the VAPID key: generate a new P-256 pair, update both public copies and the secret; devices re-subscribe
  automatically on their next visit.
- The encryption is checked against the RFC 8291 test vector and an independent decryptor (http_ece).

The editor rejects `--` comment lines, so 003 to 006 and the audit contain none.
The Bengali and Nepali policy wording was written by an AI assistant and should be reviewed by a native speaker.
003 allows only the owner account alhssn1422@gmail.com to link employees (stops with `OWNER_ACCOUNT_NOT_FOUND` if that account is missing).
To allow a second HR account later:
`insert into public.hr_owners (user_id) select id from auth.users where email = '<email>';`
