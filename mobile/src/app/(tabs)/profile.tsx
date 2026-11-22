import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Row, Screen, Text, Title } from "@/components/ui";
import { getDetails, getIds, isBranchManager } from "@/lib/api";
import { documentsOf, toneOf } from "@/lib/documents";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/lib/auth";
import { dayNames, daysLabel, longDate, t12 } from "@/lib/dates";
import { arrow, tr } from "@/lib/i18n";
import { LanguagePicker } from "@/components/LanguagePicker";
import { colors, space } from "@/lib/theme";

export default function Profile() {
  const { profile, session, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const details = useAsync(() => getDetails().catch(() => null));
  const ids = useAsync(() => getIds().catch(() => null));
  const manager = useAsync(isBranchManager);
  const idRows: [string, string][] = ids.data
    ? ([
        [tr("ids.name_en"), ids.data.name_en],
        [tr("ids.nat"), ids.data.nationality],
        [tr("ids.iqama"), ids.data.iq_no],
        [tr("ids.iqama_end"), ids.data.iq_end ? longDate(ids.data.iq_end) : ""],
        [tr("ids.passport"), ids.data.passport],
        [tr("ids.contract"), ids.data.contract_no],
        [tr("ids.contract_end"), ids.data.end_date ? longDate(ids.data.end_date) : ""],
      ] as [string, string][]).filter(([, v]) => !!v)
    : [];
  if (!profile) return null;
  const docs = documentsOf(details.data ?? null);

  const rows: [React.ComponentProps<typeof Ionicons>["name"], string, string][] = [
    ["briefcase-outline", tr("prof.position"), profile.position || "—"],
    ["storefront-outline", tr("prof.branch"), profile.branch || "—"],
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
    Alert.alert(tr("prof.out_title"), tr("prof.out_msg"), [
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
    <Screen>
      <Title>{tr("prof.title")}</Title>
      <Card style={{ alignItems: "center", paddingVertical: space(6) }}>
        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            backgroundColor: colors.surfaceAlt,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text weight="bold" style={{ fontSize: 30, color: colors.primary }}>
            {profile.name.trim().charAt(0)}
          </Text>
        </View>
        <Text weight="bold" style={{ fontSize: 22, marginTop: space(3) }}>
          {profile.name}
        </Text>
      </Card>

      <Card>
        {rows.map(([icon, label, value], i) => (
          <Row
            key={label}
            style={{
              paddingVertical: space(3),
              borderTopWidth: i ? 1 : 0,
              borderTopColor: colors.border,
              gap: space(3),
            }}
          >
            <Ionicons name={icon} size={22} color={colors.primary} />
            <Text style={{ color: colors.muted, flex: 1 }}>{label}</Text>
            <Text weight="medium" style={{ flexShrink: 1 }}>
              {value}
            </Text>
          </Row>
        ))}
      </Card>
      {idRows.length ? (
        <Card>
          <Text weight="bold" style={{ marginBottom: space(1) }}>
            {tr("ids.title")}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(2) }}>{tr("ids.private")}</Text>
          {idRows.map(([label, value]) => (
            <Row key={label} style={{ justifyContent: "space-between", paddingVertical: space(2), gap: space(3) }}>
              <Text style={{ color: colors.muted }}>{label}</Text>
              <Text weight="medium" selectable style={{ flexShrink: 1 }}>
                {value}
              </Text>
            </Row>
          ))}
        </Card>
      ) : null}
      {docs.length ? (
        <Card>
          <Text weight="bold" style={{ marginBottom: space(2) }}>
            {tr("prof.docs")}
          </Text>
          {docs.map((d) => {
            const tone = toneOf(d.level);
            return (
              <Row key={d.label} style={{ justifyContent: "space-between", paddingVertical: space(2) }}>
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
      ) : null}

      <Text style={{ color: colors.muted, textAlign: "center", marginBottom: space(4), fontSize: 14 }}>
        {tr("prof.hint")}
      </Text>

      <Card>
        <Text weight="bold" style={{ marginBottom: space(3) }}>
          {tr("lang.title")}
        </Text>
        <LanguagePicker />
      </Card>

      <View style={{ gap: space(3) }}>
        {manager.data ? (
          <Button title={tr("prof.btn_branches")} icon="business-outline" onPress={() => router.push("/branches")} />
        ) : null}
        <Button title={tr("prof.btn_att")} variant="outline" icon="finger-print-outline" onPress={() => router.push("/attendance")} />
        <Button title={tr("prof.btn_pen")} variant="outline" icon="document-text-outline" onPress={() => router.push("/penalties")} />
        <Button title={tr("prof.btn_priv")} variant="outline" icon="shield-checkmark-outline" onPress={() => router.push("/privacy")} />
        <Button title={tr("prof.signout")} variant="danger" icon="log-out-outline" onPress={logout} loading={busy} />
      </View>
    </Screen>
  );
}
