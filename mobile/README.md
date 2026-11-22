# OVE HR — Employee app

Expo (SDK 58) + Expo Router + Supabase. Four languages: Arabic (right-to-left), English, Bengali, Nepali.
Connects to the **same Lovable Cloud database** as the HR web system (`AHA-43/ove-people-hub`).

## Run it

```bash
cd mobile
cp .env.example .env      # fill URL + publishable key (same values as the web app's VITE_SUPABASE_*)
npm install
npx expo start            # scan the QR code with Expo Go
```

Checks: `npm run typecheck` and `npm run lint`.

## How employees get access

1. HR adds the employee's email in the web system (employee form → البريد الإلكتروني).
2. The employee installs the app → "أول مرة؟ أنشئ حسابك" → signs up with that email → confirms it.
3. The app links the login to the employee record by that confirmed email.

Until step 1 is done the app shows "حسابك غير مرتبط بملف موظف".

## Database

Employees never read HR tables directly. They go through security-definer functions
(`my_profile`, `my_roster`, `my_leaves`, `submit_leave_request`, …) that return only their own,
non-sensitive fields. See `../supabase/proposed/001_employee_app.sql`.

## Languages

Choose on the login screen or in Profile. Texts live in `src/lib/i18n/` (`en.ts` defines the keys; `ar.ts`, `bn.ts`, `ne.ts`
must have the same keys, which the compiler checks). The first launch follows the phone language when it is one of the four
(otherwise English). Bengali and Nepali use Noto Sans fonts. Arabic is right-to-left; on phones, switching between Arabic and
the other languages needs the app to be closed and opened once, because the direction is applied at start-up.
The Bengali and Nepali wording was written by an AI assistant: have a native speaker review it.
The penalties policy text exists in Arabic and English only.

## Screens

| Tab | File |
|---|---|
| Login / sign up / reset | `src/app/login.tsx` |
| الرئيسية (home) | `src/app/(tabs)/index.tsx` |
| جدولي (schedule, week/month) | `src/app/(tabs)/schedule.tsx` |
| الإجازات (leave requests) | `src/app/(tabs)/leave.tsx`, `src/app/leave-new.tsx` |
| الإشعارات | `src/app/(tabs)/notifications.tsx` |
| حسابي (profile, logout) | `src/app/(tabs)/profile.tsx` |
| سياسة الخصوصية | `src/app/privacy.tsx` (hostable copy: `docs/privacy-policy.html`) |

The shift for each day is calculated in `src/lib/schedule.ts`, ported from the web engine's
`cellOf()` so both show the same result.

## Push notifications

The app saves each phone's Expo push token once it has an EAS project id:

```bash
npx eas-cli@latest init     # writes extra.eas.projectId into app.json
```

Sending the push (database row → phone) is a separate Edge Function step, not built yet.
Until then, notifications appear in the in-app list.

## Store builds

```bash
npx eas-cli@latest build --platform ios       # or android
npx eas-cli@latest submit --platform ios
```

Bundle id / package: `com.ovecafe.hr`. Review notes: `docs/APP_REVIEW.md`.
