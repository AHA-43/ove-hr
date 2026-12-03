import { Link, Redirect } from "expo-router";
import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@/components/Icon";
import { LinearGradient } from "expo-linear-gradient";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, Field, Row, Text } from "@/components/ui";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useAuth } from "@/lib/auth";
import { tr } from "@/lib/i18n";
import { getRemember, setRemember, supabase } from "@/lib/supabase";
import { phoneDigits, phoneEmail } from "@/lib/phone";
import { passwordOk } from "@/lib/password";
import { PasswordRules } from "@/components/PasswordRules";
import { colors, gradients, radius, shadow, space } from "@/lib/theme";

const MARK = require("../../assets/brand/ove-mark.png");

type Mode = "in" | "up" | "reset";
type Via = "phone" | "email";
const LAST_LOGIN = "ove.lastLogin";

function authError(msg: string) {
  if (/invalid login/i.test(msg)) return tr("login.err_invalid");
  if (/not confirmed/i.test(msg)) return tr("login.err_unconfirmed");
  if (/already registered/i.test(msg)) return tr("login.err_registered");
  if (/pwned|weak|password/i.test(msg)) return tr("login.err_weak");
  if (/rate|too many/i.test(msg)) return tr("login.err_rate");
  if (/INVALID_CODE/.test(msg)) return tr("login.err_code");
  if (/WEAK_PASSWORD/.test(msg)) return tr("login.val_pw");
  if (/network|fetch/i.test(msg)) return tr("login.err_network");
  return tr("login.err_generic");
}

export default function Login() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [mode, setMode] = useState<Mode>("in");
  const [via, setVia] = useState<Via>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [remember, setRememberState] = useState(getRemember);

  // Pre-fill the last phone / email when "remember me" was on.
  useEffect(() => {
    AsyncStorage.getItem(LAST_LOGIN)
      .then((raw) => {
        if (!raw) return;
        const last = JSON.parse(raw) as { via?: Via; id?: string };
        if (last.via === "email" && last.id) {
          setVia("email");
          setEmail((v) => v || last.id || "");
        } else if (last.id) {
          setPhone((v) => v || last.id || "");
        }
      })
      .catch(() => {});
  }, []);

  if (session) return <Redirect href="/(tabs)" />;

  /** Call right before signing in so the session lands in the right storage. */
  function applyRemember(id: string) {
    setRemember(remember);
    if (remember) AsyncStorage.setItem(LAST_LOGIN, JSON.stringify({ via, id })).catch(() => {});
    else AsyncStorage.removeItem(LAST_LOGIN).catch(() => {});
  }

  async function submit() {
    setError("");
    setInfo("");
    if (via === "phone") return submitPhone();
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError(tr("login.val_email"));
    if (mode !== "reset" && pw.length < 8) return setError(tr("login.val_pw"));
    if (mode === "up" && !passwordOk(pw)) return setError(tr("pw.err_rules"));
    setBusy(true);
    try {
      if (mode === "in") {
        applyRemember(e);
        const { error } = await supabase.auth.signInWithPassword({
          email: e,
          password: pw,
        });
        if (error) throw error;
      } else if (mode === "up") {
        applyRemember(e);
        const { data, error } = await supabase.auth.signUp({
          email: e,
          password: pw,
        });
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
          base
            ? { redirectTo: `${base.replace(/\/+$/, "")}/reset-password` }
            : undefined,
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

  async function submitPhone() {
    if (phoneDigits(phone).length < 9) return setError(tr("login.val_phone"));
    if (mode === "reset") {
      setInfo(tr("login.info_phone_reset"));
      setMode("up");
      return;
    }
    if (mode === "up" && !/^\d{6}$/.test(code.trim()))
      return setError(tr("login.val_code"));
    if (pw.length < 8) return setError(tr("login.val_pw"));
    // Digits-only / one repeated character passwords are always refused by the server's leaked-password check.
    if (mode === "up" && !passwordOk(pw)) return setError(tr("pw.err_rules"));
    setBusy(true);
    try {
      if (mode === "up") {
        const { data, error } = await supabase.functions.invoke(
          "phone-signup",
          {
            body: { phone, code: code.trim(), password: pw },
          },
        );
        if (error) {
          const ctx = (error as { context?: Response }).context;
          const body =
            ctx && typeof ctx.json === "function"
              ? await ctx.json().catch(() => null)
              : null;
          throw new Error(body?.error || error.message);
        }
        if (!data?.email) throw new Error("SIGNUP_FAILED");
      }
      applyRemember(phone.trim());
      const { error } = await supabase.auth.signInWithPassword({
        email: phoneEmail(phone),
        password: pw,
      });
      if (error) throw error;
    } catch (err) {
      const msg = authError(String((err as Error)?.message));
      // A generic failure while creating an account usually means this number already has one.
      setError(mode === "up" && msg === tr("login.err_generic") ? tr("login.err_phone_exists") : msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: space(8) }}
        keyboardShouldPersistTaps="handled"
      >
        <LinearGradient
          colors={gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + space(4) }]}
        >
          <View style={[styles.orb, { width: 300, height: 300, top: -120, end: -90 }]} />
          <View style={[styles.orb, { width: 180, height: 180, bottom: -60, start: -60, opacity: 0.6 }]} />
          <LanguagePicker compact dark />
          <View style={styles.brand}>
            <Image source={MARK} style={styles.mark} resizeMode="contain" accessibilityLabel="OVE" />
            <Text style={styles.tagline}>{tr("login.tagline")}</Text>
          </View>
        </LinearGradient>

        <View style={styles.body}>
        <Card style={styles.card}>
          <Text weight="bold" style={styles.heading}>
            {mode === "in"
              ? tr("login.title_in")
              : mode === "up"
                ? tr("login.title_up")
                : tr("login.title_reset")}
          </Text>
          <View style={styles.tabs} accessibilityRole="tablist">
            {(["phone", "email"] as Via[]).map((v) => (
              <Pressable
                key={v}
                accessibilityRole="tab"
                accessibilityState={{ selected: via === v }}
                onPress={() => {
                  setVia(v);
                  setError("");
                  setInfo("");
                }}
                style={[styles.tab, via === v && styles.tabOn]}
              >
                <Ionicons
                  name={v === "phone" ? "call" : "mail"}
                  size={16}
                  color={via === v ? colors.primary : colors.muted}
                />
                <Text
                  weight="bold"
                  style={{
                    color: via === v ? colors.primary : colors.muted,
                  }}
                >
                  {v === "phone"
                    ? tr("login.via_phone")
                    : tr("login.via_email")}
                </Text>
              </Pressable>
            ))}
          </View>
          {mode === "up" ? (
            <Text style={styles.hint}>
              {via === "phone"
                ? tr("login.hint_up_phone")
                : tr("login.hint_up")}
            </Text>
          ) : null}

          {via === "phone" ? (
            <>
              <Field
                label={tr("login.phone")}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                inputMode="tel"
                autoComplete="tel"
                textContentType="telephoneNumber"
                placeholder="05XXXXXXXX"
              />
              {mode === "up" ? (
                <Field
                  label={tr("login.code")}
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  placeholder="123456"
                />
              ) : null}
            </>
          ) : (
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
          )}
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
          {mode === "up" ? <PasswordRules pw={pw} /> : null}
          {mode !== "reset" ? (
            <Pressable
              role="checkbox"
              aria-checked={remember}
              accessibilityState={{ checked: remember }}
              onPress={() => setRememberState(!remember)}
              style={styles.remember}
            >
              <View style={[styles.box, remember && styles.boxOn]}>
                {remember ? <Ionicons name="checkmark" size={16} color={colors.onPrimary} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text weight="medium">{tr("login.remember")}</Text>
                {!remember ? (
                  <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("login.remember_off")}</Text>
                ) : null}
              </View>
            </Pressable>
          ) : null}

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <Button
            title={
              mode === "in"
                ? tr("login.btn_in")
                : mode === "up"
                  ? tr("login.btn_up")
                  : tr("login.btn_reset")
            }
            onPress={submit}
            loading={busy}
          />

          <View style={{ marginTop: space(4), gap: space(1) }}>
            {mode !== "in" ? (
              <TextLink onPress={() => setMode("in")}>
                {tr("login.link_has")}
              </TextLink>
            ) : (
              <>
                <TextLink onPress={() => setMode("up")}>
                  {via === "phone"
                    ? tr("login.link_first_phone")
                    : tr("login.link_first")}
                </TextLink>
                <TextLink onPress={() => setMode("reset")}>
                  {tr("login.link_forgot")}
                </TextLink>
              </>
            )}
          </View>
        </Card>

        <Link href="/privacy" asChild>
          <Pressable style={styles.link}>
            <Row>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.muted} />
              <Text style={{ color: colors.muted }}>{tr("login.link_privacy")}</Text>
            </Row>
          </Pressable>
        </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TextLink({
  children,
  onPress,
}: {
  children: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text weight="medium" style={{ color: colors.primary, textAlign: "center" }}>
        {children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: space(5),
    paddingBottom: 128,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    overflow: "hidden",
  },
  orb: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(169,183,138,0.14)" },
  brand: { alignItems: "center", marginTop: space(10) },
  mark: { width: 156, height: 69 },
  tagline: { color: "rgba(255,255,255,0.75)", marginTop: space(4), fontSize: 16, textAlign: "center" },
  body: { width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: space(5), marginTop: -96 },
  card: { padding: space(6), borderRadius: 28, ...shadow.lg },
  heading: { fontSize: 22, textAlign: "center", marginBottom: space(4) },
  hint: {
    color: colors.muted,
    textAlign: "center",
    marginTop: -space(2),
    marginBottom: space(4),
  },
  error: { color: colors.danger, marginBottom: space(3), textAlign: "center" },
  info: {
    color: colors.success,
    marginBottom: space(3),
    textAlign: "center",
    lineHeight: 24,
  },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabs: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    marginBottom: space(5),
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tabOn: { backgroundColor: colors.surface, ...shadow.sm },
  remember: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    minHeight: 44,
    marginTop: -space(1),
    marginBottom: space(4),
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
