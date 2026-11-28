import { Ionicons } from "@/components/Icon";
import { branchName } from "@/lib/branch";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { m } from "@/lib/motion";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getPayslips, sar, type Payslip } from "@/lib/api";
import { monthTitle, shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";
import { openPayslipPdf } from "@/lib/payslipPdf";
import { useAuth } from "@/lib/auth";
import { Platform } from "react-native";

export default function Payslips() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getPayslips);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text style={{ color: colors.muted, marginBottom: space(4) }}>{tr("pay.private")}</Text>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="wallet-outline" title={tr("pay.empty_title")} hint={tr("pay.empty_hint")} />
      ) : (
        data.map((p, i) => (
          <Slip key={p.month} p={p} open={open === p.month || (open === null && i === 0)} onToggle={() => setOpen(open === p.month ? "" : p.month)} />
        ))
      )}
    </Screen>
  );
}

function Slip({ p, open, onToggle }: { p: Payslip; open: boolean; onToggle: () => void }) {
  const earnings: [string, number][] = [
    [tr("pay.basic"), p.basic],
    [tr("pay.housing"), p.housing],
    [tr("pay.transport"), p.transport],
    [tr("pay.other"), p.other_allow],
  ].filter(([, v], i) => i === 0 || (v as number) > 0) as [string, number][];
  const deductions: [string, number][] = [
    [tr("pay.absence", { n: p.absence_days }), p.absence_ded],
    [tr("pay.advance"), p.advance],
    [tr("pay.penalties"), p.penalties],
    [tr("pay.gosi"), p.gosi],
    [tr("pay.other_ded"), p.other_ded],
  ].filter(([, v]) => (v as number) > 0) as [string, number][];
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={styles.head}>
        <View style={styles.icon}>
          <Ionicons name="wallet" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text weight="bold" style={{ fontSize: 17 }}>
            {monthTitle(`${p.month}-01`)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("pay.paid_on", { date: shortDate(p.paid_at.slice(0, 10)) })}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text weight="bold" style={{ fontSize: 20, color: colors.text }}>
            {sar(p.net)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{tr("pay.net")}</Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={styles.body} {...m("expand")}>
          {p.gross > 0 ? (
            <View style={styles.split} accessibilityLabel={tr("pay.net")}>
              <View style={{ flex: Math.max(p.net, 0.0001), backgroundColor: colors.success }} />
              <View style={{ flex: Math.max(p.gross - p.net, 0.0001), backgroundColor: colors.danger, opacity: p.gross - p.net > 0.5 ? 1 : 0 }} />
            </View>
          ) : null}
          <Text weight="bold" style={styles.group}>
            {tr("pay.earnings")}
          </Text>
          {earnings.map(([k, v]) => (
            <Line key={k} k={k} v={sar(v)} />
          ))}
          <Line k={tr("pay.gross")} v={sar(p.gross)} strong />
          {deductions.length ? (
            <>
              <Text weight="bold" style={[styles.group, { marginTop: space(3) }]}>
                {tr("pay.deductions")}
              </Text>
              {deductions.map(([k, v]) => (
                <Line key={k} k={k} v={`− ${sar(v)}`} danger />
              ))}
            </>
          ) : null}
          {p.adjusted ? (
            <View style={styles.adj}>
              <View style={styles.adjIcon}>
                <Ionicons name="create-outline" size={18} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text weight="bold" style={{ color: colors.text }}>
                  {tr("pay.adj_title")}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{p.note ? tr("pay.adj_note", { note: p.note }) : tr("pay.adj_hint")}</Text>
              </View>
            </View>
          ) : null}
          {Platform.OS === "web" ? <PdfButton p={p} /> : null}
          <View style={styles.net}>
            <Text weight="bold" style={{ color: "#fff" }}>
              {tr("pay.net")}
            </Text>
            <Text weight="bold" style={{ color: "#fff", fontSize: 22 }}>
              {sar(p.net)}
            </Text>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function PdfButton({ p }: { p: Payslip }) {
  const { profile } = useAuth();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPayslipPdf(p, { name: profile?.name ?? "", branch: branchName(profile?.branch), position: profile?.position })}
      style={styles.pdf}
    >
      <Ionicons name="download-outline" size={18} color={colors.primary} />
      <Text weight="bold" style={{ color: colors.primary }}>
        {tr("pdf.download")}
      </Text>
    </Pressable>
  );
}

function Line({ k, v, strong, danger }: { k: string; v: string; strong?: boolean; danger?: boolean }) {
  return (
    <Row style={strong ? { ...styles.line, borderTopWidth: 1, borderTopColor: colors.border, marginTop: space(1) } : styles.line}>
      <Text weight={strong ? "bold" : "regular"} style={{ flex: 1, color: strong ? colors.text : colors.muted }}>
        {k}
      </Text>
      <Text weight={strong ? "bold" : "medium"} style={{ color: danger ? colors.danger : colors.text }}>
        {v}
      </Text>
    </Row>
  );
}

const styles = StyleSheet.create({
  pdf: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: space(3), paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, borderColor: colors.primary, borderStyle: "dashed" },
  head: { flexDirection: "row", alignItems: "center", gap: space(3), padding: space(4) },
  icon: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  body: { paddingHorizontal: space(4), paddingBottom: space(4), borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space(3) },
  split: { flexDirection: "row", height: 10, borderRadius: 999, overflow: "hidden", marginBottom: space(3), backgroundColor: colors.surfaceAlt },
  group: { fontSize: 13, color: colors.accent, marginBottom: space(1) },
  adj: { flexDirection: "row", alignItems: "center", gap: space(3), marginTop: space(3), padding: space(3), borderRadius: 14, backgroundColor: "#fff4de", borderWidth: 1, borderColor: "#f0dcae" },
  adjIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#fbe6b8", alignItems: "center", justifyContent: "center" },
  line: { justifyContent: "space-between", paddingVertical: space(2) },
  net: {
    marginTop: space(3),
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
