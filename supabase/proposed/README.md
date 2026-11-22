# SQL for the employee app (run in the Lovable SQL editor, in order, once each)

| File | What it does | Status |
|---|---|---|
| 001_employee_app.sql | leave requests, notifications, push tokens, employee functions | applied |
| 002_documents_attendance_swaps.sql | document dates, own attendance, shift swaps (use a comment-free copy in the editor) | applied |
| 003_security_hardening.sql | only the HR owner account can link employees; closes the fake-owner hole; tighter table privileges; request caps | **run next** |
| 004_penalties_policy.sql | stores the disciplinary penalties policy (Arabic + English); only linked employees can read it | run after 003 |
| 005_penalties_bengali.sql | Bengali wording of the policy (separate row; the app falls back to English if missing) | run after 004 |
| 006_penalties_nepali.sql | Nepali wording of the policy (same) | run after 004 |
| audit_readonly.sql | read-only security check; no row starting with PROBLEM_ means clean | run last |

The editor rejects `--` comment lines, so 003 to 006 and the audit contain none.
The Bengali and Nepali policy wording was written by an AI assistant and should be reviewed by a native speaker.
003 allows only the owner account alhssn1422@gmail.com to link employees (stops with `OWNER_ACCOUNT_NOT_FOUND` if that account is missing).
To allow a second HR account later:
`insert into public.hr_owners (user_id) select id from auth.users where email = '<email>';`
