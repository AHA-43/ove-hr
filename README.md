# OVE HR

OVE HR is a prototype for organizing workforce records across multiple branches. Its data model connects employees to branches, departments, reporting lines, shifts, attendance and leave requests.

## Business rules captured in the model

- Biometric device identifiers map to an employee record, even when the device uses a different display name.
- Shift templates account for schedules that cross midnight.
- Leave requests can be pending, approved or rejected.

The prototype uses Next.js, TypeScript, Prisma and PostgreSQL. See [the data model](schema.prisma) for the underlying relationships.

## التشغيل على Mac (أول مرة)

1. ثبّت Node.js 20 أو أحدث من nodejs.org
2. افتح Terminal داخل مجلد المشروع، ونفّذ:
   ```
   npm install
   cp .env.example .env
   ```
3. افتح ملف `.env` وغيّر `كلمة_السر_هنا` بكلمة سر قاعدة البيانات
4. أنشئ الجداول في Supabase:
   ```
   npx prisma migrate dev --name init
   ```
5. شغّل الموقع:
   ```
   npm run dev
   ```
6. افتح المتصفح على http://localhost:3000

## ملاحظة
الرابط المستخدم هو Transaction pooler. إذا فشل أمر migrate، أخبرني بالخطأ كما يظهر.
