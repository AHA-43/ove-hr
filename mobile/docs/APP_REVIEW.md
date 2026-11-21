# App Store / Google Play review notes

## Demo account flow (do this before submitting)

Apple and Google reviewers must be able to log in. The app only shows data to a login whose
email is saved on an employee record, so prepare a demo employee:

1. In the HR web system → **الموظفون** → **إضافة موظف**:
   - Name: `موظف تجريبي` (Demo Employee), branch: any, shift e.g. 06:00–14:00, rest day: Friday.
   - **البريد الإلكتروني (لتطبيق الموظف)**: a mailbox you control, e.g. `appreview@<your-domain>`.
2. In the mobile app → **أول مرة؟ أنشئ حسابك** → sign up with that email and a strong password.
   Open the confirmation email and confirm.
3. Log in once and check: home shows today's shift, schedule shows the week, submit one leave
   request, then approve it from the web system so a notification appears.
4. Keep this employee **active** while the app is in review. Don't use a real employee's account.

## Text to paste into "App Review Information → Notes"

```
OVE HR is an internal app for employees of OVE Café (Al-Ahsa, Saudi Arabia).
Accounts are linked to employee records created by HR, so public sign-up only works
for emails registered by HR.

Demo account (already linked to a demo employee record):
  Email:    <demo email>
  Password: <demo password>

What to test:
- Home: today's shift and pending leave requests.
- جدولي (Schedule): weekly / monthly shifts.
- الإجازات (Leave): submit a request (type, dates, reason) and see its status.
- الإشعارات (Notifications): decisions on leave requests and schedule publications.
- حسابي (Profile): basic info, privacy policy, logout.

The UI is in Arabic (right-to-left). No purchases, no location, no tracking.
```

## Store listing checklist

- Privacy policy URL: host `docs/privacy-policy.html` (e.g. GitHub Pages or your website)
  and paste the URL in App Store Connect and Google Play Console.
  Replace the placeholder contact email in `src/lib/privacy.ts` first, then regenerate.
- App Privacy ("nutrition label"): Contact Info → Email; Identifiers → User ID / Device ID (push token);
  User Content → leave reason text. Used for App Functionality only. Not used for tracking.
- Account deletion: Apple requires a way to request deletion. The privacy policy explains it is done
  through HR; if Apple asks for in-app deletion, add a "طلب حذف الحساب" button (not built yet).
- Age rating: 4+. Category: Business.
- Encryption: `ITSAppUsesNonExemptEncryption` is already set to `false` (HTTPS only).
