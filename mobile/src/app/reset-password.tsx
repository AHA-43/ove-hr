// Landing page for the "reset password" email link (opened in the browser).
// Supabase redirects here with the recovery session in the URL; the employee sets a new password.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Button, Card, Field, Loading, Screen, Text } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { colors, space } from "@/lib/theme";

type Stage = "checking" | "ready" | "invalid" | "done";

function readRecoveryFromUrl() {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(window.location.search);
  return {
    access_token: hash.get("access_token"),
    refresh_token: hash.get("refresh_token"),
    code: query.get("code"),
    error: hash.get("error_description") || query.get("error_description"),
  };
}

export default function ResetPassword() {
  const [stage, setStage] = useState<Stage>("checking");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const u = readRecoveryFromUrl();
    let p: Promise<boolean>;
    if (!u || u.error) p = Promise.resolve(false);
    else if (u.access_token && u.refresh_token)
      p = supabase.auth
        .setSession({ access_token: u.access_token, refresh_token: u.refresh_token })
        .then(({ error }) => !error);
    else if (u.code) p = supabase.auth.exchangeCodeForSession(u.code).then(({ error }) => !error);
    else p = Promise.resolve(false);
    p.then((ok) => {
      // Remove the tokens from the address bar once used.
      if (Platform.OS === "web" && typeof window !== "undefined")
        window.history.replaceState(null, "", window.location.pathname);
      setStage(ok ? "ready" : "invalid");
    });
  }, []);

  async function save() {
    setErr("");
    if (pw.length < 8) return setErr("كلمة المرور ٨ أحرف على الأقل.");
    if (pw !== pw2) return setErr("كلمتا المرور غير متطابقتين.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      await supabase.auth.signOut();
      setStage("done");
    } catch (e) {
      const m = String((e as Error)?.message || "");
      setErr(/pwned|weak/i.test(m) ? "كلمة المرور ضعيفة أو مسرّبة. اختر كلمة أقوى." : "تعذّر حفظ كلمة المرور. اطلب رابطاً جديداً.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ height: space(8) }} />
      <Card>
        {stage === "checking" ? (
          <Loading label="جارٍ التحقق من الرابط…" />
        ) : stage === "invalid" ? (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(2) }}>
              الرابط غير صالح أو منتهي
            </Text>
            <Text style={{ color: colors.muted, textAlign: "center", marginBottom: space(4) }}>
              اطلب رابطاً جديداً من «نسيت كلمة المرور؟» في شاشة الدخول.
            </Text>
            <Button title="الذهاب لتسجيل الدخول" onPress={() => router.replace("/login")} />
          </>
        ) : stage === "done" ? (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(2) }}>
              تم تغيير كلمة المرور ✅
            </Text>
            <Text style={{ color: colors.muted, textAlign: "center", marginBottom: space(4) }}>
              سجّل الدخول الآن بكلمة المرور الجديدة.
            </Text>
            <Button title="تسجيل الدخول" onPress={() => router.replace("/login")} />
          </>
        ) : (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(4) }}>
              كلمة مرور جديدة
            </Text>
            <Field label="كلمة المرور الجديدة" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
            <Field label="تأكيد كلمة المرور" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" onSubmitEditing={save} />
            {err ? (
              <Text accessibilityRole="alert" style={{ color: colors.danger, textAlign: "center", marginBottom: space(3) }}>
                {err}
              </Text>
            ) : null}
            <Button title="حفظ" onPress={save} loading={busy} />
          </>
        )}
      </Card>
    </Screen>
  );
}
