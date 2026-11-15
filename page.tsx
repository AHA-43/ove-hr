import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home() {
  let status = "متصل بقاعدة البيانات";
  let branches = 0;
  try {
    branches = await prisma.branch.count();
  } catch {
    status = "تعذر الاتصال بقاعدة البيانات، راجع ملف .env";
  }

  return (
    <main style={{ padding: 32, maxWidth: 720, margin: "0 auto" }}>
      <h1 style={{ color: "var(--ove-dark)" }}>OVE HR</h1>
      <p style={{ color: "var(--muted)" }}>الهيكل الأساسي جاهز</p>
      <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, padding: 20 }}>
        <p>حالة الاتصال: {status}</p>
        <p>عدد الفروع المسجلة: {branches}</p>
      </div>
    </main>
  );
}
