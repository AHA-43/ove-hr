import { Ionicons } from "@/components/Icon";
import { branchName } from "@/lib/branch";
import { router } from "expo-router";
import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Chips, ListRow, Row, Section, Text } from "@/components/ui";
import { getDetails, getIds, isBranchManager } from "@/lib/api";
import { documentsOf, toneOf } from "@/lib/documents";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/lib/auth";
import { dayNames, daysLabel, longDate, t12 } from "@/lib/dates";
import { arrow, getLang, tr } from "@/lib/i18n";
import { m } from "@/lib/motion";
import { LanguagePicker } from "@/components/LanguagePicker";
import { PushRow } from "@/components/PushCard";
import { colors, gradients, radius, shadow, space, TABBAR_SPACE , setThemePref, themePref } from "@/lib/theme";

function Stat({ icon, label, value, tint, fg, small }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; value: string; tint: string; fg: string; small?: boolean }) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={18} color={fg} />
      </View>
      <Text weight="bold" numberOfLines={2} style={{ fontSize: small ? 13 : 16, textAlign: "center", lineHeight: small ? 18 : 22 }}>
        {value}
      </Text>
      <Text style={{ fontSize: 11.5, color: colors.muted, textAlign: "center" }}>{label}</Text>
    </View>
  );
}

export default function Profile() {
  const { profile, session, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const details = useAsync(() => getDetails().catch(() => null));
  const ids = useAsync(() => getIds().catch(() => null));
  const manager = useAsync(isBranchManager);
  // Saudis carry a national ID (starts with 1); everyone else an iqama (starts with 2).
  const saudi = !!ids.data && (/سعود|saudi/i.test(ids.data.nationality || "") || /^1/.test(ids.data.iq_no || ""));
  const idRows: [string, string][] = ids.data
    ? ([
        [tr("ids.name_en"), ids.data.name_en],
        [tr("ids.nat"), ids.data.nationality],
        [saudi ? tr("ids.national") : tr("ids.iqama"), ids.data.iq_no],
        [saudi ? tr("ids.national_end") : tr("ids.iqama_end"), ids.data.iq_end ? longDate(ids.data.iq_end) : ""],
        [tr("ids.passport"), ids.data.passport],
        [tr("ids.contract"), ids.data.contract_no],
        [tr("ids.contract_end"), ids.data.end_date ? longDate(ids.data.end_date) : ""],
      ] as [string, string][]).filter(([, v]) => !!v)
    : [];
  if (!profile) return null;
  const docs = documentsOf(details.data ?? null);

  const rows: [React.ComponentProps<typeof Ionicons>["name"], string, string][] = [
    ["briefcase-outline", tr("prof.position"), profile.position || "—"],
    ["storefront-outline", tr("prof.branch"), branchName(profile.branch) || "—"],
    ["people-outline", tr("prof.cat"), profile.cat || "—"],
    ["mail-outline", tr("prof.email"), session?.user.email ?? "—"],
    ["call-outline", tr("prof.phone"), profile.phone || "—"],
    [
      "time-outline",
      tr("prof.shift"),
      profile.shift_in && profile.shift_out ? `${t12(profile.shift_in)} ${arrow()} ${t12(profile.shift_out)}` : "—",
    ],
    ["cafe-outline", tr("prof.rest"), profile.rest_day !== "" ? (dayNames()[+profile.rest_day] ?? "—") : tr("prof.no_rest")],
    ["calendar-outline", tr("prof.start"), profile.start_date ? longDate(profile.start_date) : "—"],
    ["airplane-outline", tr("prof.balance"), profile.annual_leave ? daysLabel(+profile.annual_leave) : "—"],
  ];

  function logout() {
    alertBox(tr("prof.out_title"), tr("prof.out_msg"), [
      { text: tr("common.dismiss"), style: "cancel" },
      {
        text: tr("prof.out_btn"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await signOut();
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: TABBAR_SPACE }}>
      <LinearGradient
        colors={gradients.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + space(6) }]}
      >
        <View style={[styles.orb, { width: 240, height: 240, top: -100, start: -60 }]} />
        <View style={styles.avatarRing}>
          <View style={styles.avatar}>
            <Text weight="bold" style={{ fontSize: 34, color: colors.primaryDark }}>
              {profile.name.trim().charAt(0)}
            </Text>
          </View>
        </View>
        <Text weight="bold" style={styles.name}>
          {profile.name}
        </Text>
        <Text style={styles.role}>
          {[profile.position, branchName(profile.branch)].filter(Boolean).join(" · ") || "—"}
        </Text>
      </LinearGradient>

      <View style={styles.body}>
        {/* The three numbers people open this page for */}
        <View style={styles.stats}>
          <Stat icon="airplane" label={tr("prof.stat_balance")} value={profile.annual_leave ? daysLabel(+profile.annual_leave) : "—"} tint={colors.successBg} fg={colors.success} />
          <Stat
            icon="time"
            label={tr("prof.stat_shift")}
            value={profile.shift_in && profile.shift_out ? `${t12(profile.shift_in)} ${arrow()} ${t12(profile.shift_out)}` : "—"}
            tint={colors.primarySoft}
            fg={colors.primary}
            small
          />
          <Stat
            icon="cafe"
            label={tr("prof.stat_rest")}
            value={profile.rest_day !== "" ? (dayNames()[+profile.rest_day] ?? "—") : tr("prof.no_rest")}
            tint={colors.sand}
            fg={colors.gold}
          />
        </View>

        {docs.length ? (
          <>
            <Section title={tr("prof.docs")} />
            <Card>
              {docs.map((d, i) => {
                const tone = toneOf(d.level);
                return (
                  <Row
                    key={d.label}
                    style={{
                      justifyContent: "space-between",
                      paddingVertical: space(3),
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.muted }}>{d.label}</Text>
                    <View style={{ backgroundColor: tone.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text weight="bold" style={{ color: tone.fg, fontSize: 13 }}>
                        {d.text}
                      </Text>
                    </View>
                  </Row>
                );
              })}
            </Card>
          </>
        ) : null}

        <Section title={tr("prof.my_data")} />
        <Card style={{ paddingVertical: space(1) }}>
          {rows.slice(0, more ? rows.length : 3).map(([icon, label, value], i) => (
            <View key={label} {...(i >= 3 ? m("expand") : {})}>
              <ListRow first={!i} icon={icon} label={label} value={value} />
            </View>
          ))}
          <Pressable accessibilityRole="button" onPress={() => setMore(!more)} style={styles.moreBtn}>
            <Text weight="bold" style={{ color: colors.accent }}>
              {more ? tr("prof.show_less") : tr("prof.show_more")}
            </Text>
            <Ionicons name={more ? "chevron-up" : "chevron-down"} size={16} color={colors.accent} />
          </Pressable>
        </Card>
        {more && idRows.length ? (
          <View {...m("expand")}>
          <Card>
            <Row style={{ gap: space(2), marginBottom: space(2) }}>
              <Ionicons name="lock-closed" size={14} color={colors.accent} />
              <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>{tr("ids.private")}</Text>
            </Row>
            {idRows.map(([label, value], i) => (
              <Row
                key={label}
                style={{ justifyContent: "space-between", paddingVertical: space(3), gap: space(3), borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}
              >
                <Text style={{ color: colors.muted }}>{label}</Text>
                <Text weight="medium" selectable style={{ flexShrink: 1 }}>
                  {value}
                </Text>
              </Row>
            ))}
          </Card>
          </View>
        ) : null}
        <Text style={{ color: colors.muted, textAlign: "center", marginVertical: space(2), fontSize: 13 }}>{tr("prof.hint")}</Text>

        <Section title={tr("prof.grp_money")} />
        <Card style={{ paddingVertical: space(1) }}>
          <ListRow first icon="wallet" label={tr("nav.payslips")} onPress={() => router.push("/payslips")} />
          <ListRow icon="folder-open" label={tr("nav.documents")} onPress={() => router.push("/documents")} />
          <ListRow icon="create" label={tr("ct.title")} onPress={() => router.push("/contracts")} />
          <ListRow icon="card" label={tr("ib.btn")} onPress={() => router.push("/iban")} />
        </Card>
        <Section title={tr("prof.grp_work")} />
        <Card style={{ paddingVertical: space(1) }}>
          {manager.data ? (
            <ListRow first icon="business" label={tr("prof.btn_branches")} onPress={() => router.push("/branches")} />
          ) : null}
          <ListRow first={!manager.data} icon="finger-print" label={tr("prof.btn_att")} onPress={() => router.push("/attendance")} />
          <ListRow icon="megaphone" label={tr("ann.title")} onPress={() => router.push("/announcements")} />
          <ListRow icon="cube" label={tr("asset.title")} onPress={() => router.push("/assets")} />
          <ListRow icon="calendar" label={tr("av.btn")} onPress={() => router.push("/availability")} />
          <ListRow icon="alert-circle" label={tr("mp.btn")} onPress={() => router.push("/my-penalties")} />
          <ListRow icon="document-text" label={tr("prof.btn_pen")} onPress={() => router.push("/penalties")} />
        </Card>
        <Section title={tr("prof.prefs")} />
        <Card>
          <Text weight="medium" style={{ color: colors.muted, fontSize: 13, marginBottom: space(2) }}>
            {tr("lang.title")}
          </Text>
          <LanguagePicker fill />
          <Text weight="medium" style={{ color: colors.muted, fontSize: 13, marginTop: space(3), marginBottom: space(2) }}>
            {tr("theme.title")}
          </Text>
          <Chips
            fill
            value={themePref()}
            onChange={(v) => setThemePref(v)}
            options={[
              { value: "light", label: tr("theme.light"), icon: "sunny" },
              { value: "dark", label: tr("theme.dark"), icon: "moon" },
              { value: "auto", label: tr("theme.auto"), icon: "phone-portrait" },
            ]}
          />
          <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("theme.hint")}</Text>
        </Card>
        <Section title={tr("prof.grp_help")} />
        <Card style={{ paddingVertical: space(1) }}>
          <PushRow first />
          <ListRow icon="chatbubble-ellipses" label={tr("sg.btn")} onPress={() => router.push("/suggestion")} />
          <ListRow icon="shield-checkmark" label={tr("prof.btn_priv")} onPress={() => router.push("/privacy")} />
          <ListRow
            icon="help-circle"
            label={tr("prof.btn_help")}
            onPress={() => {
              // Arabic: the full user guide; other languages: the install guide in their language.
              const file = getLang() === "ar" ? "app-ar.pdf" : `${getLang()}.pdf`;
              if (typeof window !== "undefined") window.open(`/guide/${file}`, "_blank");
            }}
          />
        </Card>
        <Card style={{ paddingVertical: space(1) }}>
          <ListRow
            first
            icon="log-out"
            label={busy ? tr("common.loading") : tr("prof.signout")}
            tone={{ fg: colors.danger, bg: colors.dangerBg }}
            onPress={busy ? undefined : logout}
          />
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: space(2), marginBottom: space(2) },
  stat: { flex: 1, alignItems: "center", gap: 6, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: space(3), paddingHorizontal: space(2), ...shadow.md },
  statIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  moreBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: space(3), borderTopWidth: 1, borderTopColor: colors.border },
  hero: {
    alignItems: "center",
    paddingHorizontal: space(5),
    paddingBottom: 72,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: "hidden",
  },
  orb: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(169,183,138,0.14)" },
  avatarRing: { padding: 4, borderRadius: 999, borderWidth: 2, borderColor: "rgba(255,255,255,0.25)" },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.olive,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { color: "#fff", fontSize: 24, marginTop: space(3), textAlign: "center" },
  role: { color: "rgba(255,255,255,0.72)", marginTop: 2, textAlign: "center" },
  body: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: space(5), marginTop: -48 },
});
