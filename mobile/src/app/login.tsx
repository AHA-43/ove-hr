import { Link, Redirect } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from "react-native";
import { Button, Card, Field, Screen, Text } from "@/components/ui";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useAuth } from "@/lib/auth";
import { tr } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { colors, space } from "@/lib/theme";

type Mode = "in" | "up" | "reset";

function authError(msg: string) {
  if (/invalid login/i.test(msg)) return tr("login.err_invalid");
  if (/not confirmed/i.test(msg)) return tr("login.err_unconfirmed");
  if (/already registered/i.test(msg)) return tr("login.err_registered");
  if (/pwned|weak|password/i.test(msg)) return tr("login.err_weak");
  if (/rate|too many/i.test(msg)) return tr("login.err_rate");
  if (/network|fetch/i.test(msg)) return tr("login.err_network");
  return tr("login.err_generic");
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
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError(tr("login.val_email"));
    if (mode !== "reset" && pw.length < 8) return setError(tr("login.val_pw"));
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password: pw });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({ email: e, password: pw });
        if (error) throw error;
        if (!data.session) {
          setInfo(tr("login.info_signup"));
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
        setInfo(tr("login.info_reset"));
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
        <View style={{ marginTop: space(2) }}>
          <LanguagePicker compact />
        </View>
        <View style={styles.brand}>
          <Text weight="bold" style={styles.logo}>
            o v e
          </Text>
          <View style={styles.logoBar} />
          <Text style={{ color: colors.muted, marginTop: space(3) }}>{tr("login.tagline")}</Text>
        </View>

        <Card>
          <Text weight="bold" style={styles.heading}>
            {mode === "in" ? tr("login.title_in") : mode === "up" ? tr("login.title_up") : tr("login.title_reset")}
          </Text>
          {mode === "up" ? (
            <Text style={styles.hint}>{tr("login.hint_up")}</Text>
          ) : null}

          <Field
            label={tr("login.email")}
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
              label={tr("login.password")}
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
            title={mode === "in" ? tr("login.btn_in") : mode === "up" ? tr("login.btn_up") : tr("login.btn_reset")}
            onPress={submit}
            loading={busy}
          />

          <View style={{ marginTop: space(4), gap: space(1) }}>
            {mode !== "in" ? (
              <TextLink onPress={() => setMode("in")}>{tr("login.link_has")}</TextLink>
            ) : (
              <>
                <TextLink onPress={() => setMode("up")}>{tr("login.link_first")}</TextLink>
                <TextLink onPress={() => setMode("reset")}>{tr("login.link_forgot")}</TextLink>
              </>
            )}
          </View>
        </Card>

        <Link href="/privacy" asChild>
          <Pressable style={styles.link}>
            <Text style={{ color: colors.muted, textDecorationLine: "underline" }}>{tr("login.link_privacy")}</Text>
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
  brand: { alignItems: "center", marginTop: space(8), marginBottom: space(6) },
  logo: { fontSize: 52, color: colors.primaryDark, letterSpacing: 6, writingDirection: "ltr" },
  logoBar: { width: 110, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: -4 },
  heading: { fontSize: 22, textAlign: "center", marginBottom: space(4) },
  hint: { color: colors.muted, textAlign: "center", marginTop: -space(2), marginBottom: space(4) },
  error: { color: colors.danger, marginBottom: space(3), textAlign: "center" },
  info: { color: colors.success, marginBottom: space(3), textAlign: "center", lineHeight: 24 },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
