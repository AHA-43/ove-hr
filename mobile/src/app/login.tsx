import { Link, Redirect } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from "react-native";
import { Button, Card, Field, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { colors, space } from "@/lib/theme";

type Mode = "in" | "up" | "reset";

function authError(msg: string) {
  if (/invalid login/i.test(msg)) return "البريد أو كلمة المرور غير صحيحة.";
  if (/not confirmed/i.test(msg)) return "أكّد بريدك أولاً من الرسالة التي وصلتك.";
  if (/already registered/i.test(msg)) return "هذا البريد مسجّل مسبقاً. سجّل الدخول.";
  if (/pwned|weak|password/i.test(msg)) return "كلمة المرور ضعيفة. استخدم ٨ أحرف على الأقل.";
  if (/rate|too many/i.test(msg)) return "محاولات كثيرة. انتظر قليلاً ثم حاول.";
  if (/network|fetch/i.test(msg)) return "تعذّر الاتصال. تأكد من الإنترنت.";
  return "حدث خطأ. حاول مرة أخرى.";
}

export default function Login() {
  const { session } = useAuth();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  if (session) return <Redirect href="/(tabs)" />;

  async function submit() {
    setError("");
    setInfo("");
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError("أدخل بريداً إلكترونياً صحيحاً.");
    if (mode !== "reset" && pw.length < 8) return setError("كلمة المرور ٨ أحرف على الأقل.");
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password: pw });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email: e, password: pw });
        if (error) throw error;
        if (!data.session) {
          setInfo("أرسلنا رسالة تأكيد إلى بريدك. افتحها ثم ارجع وسجّل الدخول.");
          setMode("in");
        }
      } else {
        // The email link opens the web version's reset page (works for phone and browser users).
        const base =
          Platform.OS === "web" && typeof window !== "undefined"
            ? window.location.origin
            : process.env.EXPO_PUBLIC_WEB_URL;
        const { error } = await supabase.auth.resetPasswordForEmail(
          e,
          base ? { redirectTo: `${base.replace(/\/+$/, "")}/reset-password` } : undefined,
        );
        if (error) throw error;
        setInfo("إذا كان البريد مسجّلاً ستصلك رسالة لإعادة تعيين كلمة المرور.");
        setMode("in");
      }
    } catch (err) {
      setError(authError(String((err as Error)?.message)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={styles.brand}>
          <Text weight="bold" style={styles.logo}>
            o v e
          </Text>
          <View style={styles.logoBar} />
          <Text style={{ color: colors.muted, marginTop: space(3) }}>تطبيق موظفي OVE Café</Text>
        </View>

        <Card>
          <Text weight="bold" style={styles.heading}>
            {mode === "in" ? "تسجيل الدخول" : mode === "up" ? "إنشاء حساب موظف" : "نسيت كلمة المرور"}
          </Text>
          {mode === "up" ? (
            <Text style={styles.hint}>استخدم نفس البريد الذي سجّلته لك الموارد البشرية.</Text>
          ) : null}

          <Field
            label="البريد الإلكتروني"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="name@example.com"
          />
          {mode !== "reset" ? (
            <Field
              label="كلمة المرور"
              value={pw}
              onChangeText={setPw}
              secureTextEntry
              autoComplete={mode === "up" ? "new-password" : "current-password"}
              textContentType={mode === "up" ? "newPassword" : "password"}
              onSubmitEditing={submit}
            />
          ) : null}

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <Button
            title={mode === "in" ? "دخول" : mode === "up" ? "إنشاء الحساب" : "إرسال رابط إعادة التعيين"}
            onPress={submit}
            loading={busy}
          />

          <View style={{ marginTop: space(4), gap: space(1) }}>
            {mode !== "in" ? (
              <TextLink onPress={() => setMode("in")}>عندي حساب، تسجيل الدخول</TextLink>
            ) : (
              <>
                <TextLink onPress={() => setMode("up")}>أول مرة؟ أنشئ حسابك</TextLink>
                <TextLink onPress={() => setMode("reset")}>نسيت كلمة المرور؟</TextLink>
              </>
            )}
          </View>
        </Card>

        <Link href="/privacy" asChild>
          <Pressable style={styles.link}>
            <Text style={{ color: colors.muted, textDecorationLine: "underline" }}>سياسة الخصوصية</Text>
          </Pressable>
        </Link>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text weight="medium" style={{ color: colors.primary }}>
        {children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", marginTop: space(10), marginBottom: space(8) },
  logo: { fontSize: 52, color: colors.primaryDark, letterSpacing: 6, writingDirection: "ltr" },
  logoBar: { width: 110, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: -4 },
  heading: { fontSize: 22, textAlign: "center", marginBottom: space(4) },
  hint: { color: colors.muted, textAlign: "center", marginTop: -space(2), marginBottom: space(4) },
  error: { color: colors.danger, marginBottom: space(3), textAlign: "center" },
  info: { color: colors.success, marginBottom: space(3), textAlign: "center", lineHeight: 24 },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
