// Landing page for the "reset password" email link (opened in the browser).
// Supabase redirects here with the recovery session in the URL; the employee sets a new password.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Button, Card, Field, Loading, Screen, Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { colors, space } from "@/lib/theme";
import { PasswordRules } from "@/components/PasswordRules";
import { passwordOk } from "@/lib/password";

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
    if (pw.length < 8) return setErr(tr("rp.err_len"));
    if (!passwordOk(pw)) return setErr(tr("pw.err_rules"));
    if (pw !== pw2) return setErr(tr("rp.err_match"));
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw error;
      await supabase.auth.signOut();
      setStage("done");
    } catch (e) {
      const m = String((e as Error)?.message || "");
      setErr(/pwned|weak/i.test(m) ? tr("login.err_weak") : tr("rp.err_fail"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ height: space(8) }} />
      <Card>
        {stage === "checking" ? (
          <Loading label={tr("rp.checking")} />
        ) : stage === "invalid" ? (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(2) }}>
              {tr("rp.invalid_title")}
            </Text>
            <Text style={{ color: colors.muted, textAlign: "center", marginBottom: space(4) }}>
              {tr("rp.invalid_hint")}
            </Text>
            <Button title={tr("rp.go_login")} onPress={() => router.replace("/login")} />
          </>
        ) : stage === "done" ? (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(2) }}>
              {tr("rp.done_title")}
            </Text>
            <Text style={{ color: colors.muted, textAlign: "center", marginBottom: space(4) }}>
              {tr("rp.done_hint")}
            </Text>
            <Button title={tr("rp.login")} onPress={() => router.replace("/login")} />
          </>
        ) : (
          <>
            <Text weight="bold" style={{ fontSize: 20, textAlign: "center", marginBottom: space(4) }}>
              {tr("rp.new_title")}
            </Text>
            <Field label={tr("rp.new_pw")} value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
            <PasswordRules pw={pw} />
            <Field label={tr("rp.confirm")} value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" onSubmitEditing={save} />
            {err ? (
              <Text accessibilityRole="alert" style={{ color: colors.danger, textAlign: "center", marginBottom: space(3) }}>
                {err}
              </Text>
            ) : null}
            <Button title={tr("rp.save")} onPress={save} loading={busy} />
          </>
        )}
      </Card>
    </Screen>
  );
}
