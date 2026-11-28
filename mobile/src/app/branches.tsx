import { Ionicons } from "@/components/Icon";
import { branchName } from "@/lib/branch";
import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  Card,
  Empty,
  ErrorState,
  Loading,
  Row,
  Screen,
  Text,
} from "@/components/ui";
import { MgrReviews } from "@/components/MgrReviews";
import { KudosSheet } from "@/components/KudosSheet";
import { getTeamWeek, noteLabel } from "@/lib/api";
import { router } from "expo-router";
import {
  addDays,
  dayShortNames,
  diffDays,
  parse,
  shortDate,
  t12,
  today,
  weekDays,
  weekStart,
} from "@/lib/dates";
import { arrow, tr, useI18n } from "@/lib/i18n";
import { cellOf } from "@/lib/schedule";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

/** Branch manager: who works on a given day in each branch, their shift, and whether they have punched in. */
export default function Branches() {
  const { rtl } = useI18n();
  const [ws, setWs] = useState(weekStart(today()));
  const [day, setDay] = useState(today());
  const [branch, setBranch] = useState("");
  const [kudos, setKudos] = useState<{ id: string; name: string } | null>(null);
  const days = weekDays(ws);
  const { data, error, loading, refreshing, refresh, retry } = useAsync(
    () => getTeamWeek(addDays(days[0], -1), days[6]),
    [ws],
  );

  const moveWeek = (n: number) => {
    const next = addDays(ws, 7 * n);
    setWs(next);
    setDay(n > 0 ? next : addDays(next, 6) < today() ? addDays(next, 6) : next);
  };

  const branches = data
    ? Array.from(new Set(data.team.map((m) => m.branch || "—")))
    : [];
  const shown = data
    ? data.team.filter((m) => !branch || m.branch === branch)
    : [];
  const nowIso = new Date().toISOString().slice(0, 16);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <MgrReviews key={refreshing ? "r" : "n"} />
      <Pressable accessibilityRole="button" onPress={() => router.push("/announcements")} style={styles.annBtn}>
        <Ionicons name="megaphone" size={20} color={colors.gold} />
        <Text weight="bold" style={{ flex: 1 }}>
          {tr("ann.title")}
        </Text>
        <Text weight="medium" style={{ color: colors.accent }}>
          {tr("ann.new")}
        </Text>
      </Pressable>
      <Row style={{ justifyContent: "space-between", marginBottom: space(3) }}>
        <Pressable
          onPress={() => moveWeek(-1)}
          hitSlop={12}
          accessibilityLabel={tr("br.prev")}
        >
          <Ionicons
            name={rtl ? "chevron-forward" : "chevron-back"}
            size={26}
            color={colors.primary}
          />
        </Pressable>
        <Text weight="bold">
          {shortDate(days[0])} {arrow()} {shortDate(days[6])}
        </Text>
        <Pressable
          onPress={() => moveWeek(1)}
          hitSlop={12}
          accessibilityLabel={tr("br.next")}
        >
          <Ionicons
            name={rtl ? "chevron-back" : "chevron-forward"}
            size={26}
            color={colors.primary}
          />
        </Pressable>
      </Row>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginBottom: space(3) }}
        contentContainerStyle={{ gap: space(2), alignItems: "flex-start" }}
      >
        {days.map((d) => {
          const on = d === day;
          return (
            <Pressable
              key={d}
              onPress={() => setDay(d)}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text
                weight="bold"
                style={{
                  color: on ? colors.onPrimary : colors.primary,
                  fontSize: 13,
                }}
              >
                {dayShortNames()[parse(d).getDay()]}
              </Text>
              <Text
                style={{
                  color: on ? colors.onPrimary : colors.muted,
                  fontSize: 12,
                }}
              >
                {parse(d).getDate()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {branches.length > 1 ? (
        <Row style={{ flexWrap: "wrap", marginBottom: space(3) }}>
          {["", ...branches].map((b) => (
            <Pressable
              key={b || "all"}
              onPress={() => setBranch(b)}
              style={[styles.pill, branch === b && styles.chipOn]}
            >
              <Text
                weight="medium"
                style={{
                  color: branch === b ? colors.onPrimary : colors.primary,
                  fontSize: 13,
                }}
              >
                {branchName(b) || tr("br.all")}
              </Text>
            </Pressable>
          ))}
        </Row>
      ) : null}

      {data
        ? (() => {
            const t = today();
            const docs = data.team.flatMap((m) => {
              const out: { m: typeof m; kind: string; days: number }[] = [];
              if (m.iq_end && m.nationality !== "سعودي")
                out.push({
                  m,
                  kind: tr("doc.iqama"),
                  days: diffDays(m.iq_end, t),
                });
              if (m.hc_end && m.nationality !== "سعودي")
                out.push({
                  m,
                  kind: tr("doc.health"),
                  days: diffDays(m.hc_end, t),
                });
              return out.filter(
                (x) => x.days <= 30 && (!branch || x.m.branch === branch),
              );
            });
            return docs.length ? (
              <Card style={{ borderWidth: 1, borderColor: colors.danger }}>
                <Text weight="bold" style={{ marginBottom: space(2) }}>
                  {tr("br.docs")}
                </Text>
                {docs
                  .sort((a, b) => a.days - b.days)
                  .map((x) => (
                    <Row
                      key={x.m.emp_id + x.kind}
                      style={{
                        justifyContent: "space-between",
                        paddingVertical: space(1),
                      }}
                    >
                      <Text>
                        {x.m.name} · {x.kind}
                      </Text>
                      <Text
                        weight="bold"
                        style={{
                          color: x.days < 0 ? colors.danger : colors.warning,
                          fontSize: 13,
                        }}
                      >
                        {x.days < 0
                          ? tr("br.doc_expired", { n: -x.days })
                          : tr("br.doc_left", { n: x.days })}
                      </Text>
                    </Row>
                  ))}
              </Card>
            ) : null;
          })()
        : null}

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !shown.length ? (
        <Empty
          icon="people-outline"
          title={tr("br.empty")}
          hint={tr("br.empty_hint")}
        />
      ) : (
        (branch ? [branch] : branches).map((b) => {
          const members = shown.filter((m) => (m.branch || "—") === b);
          let working = 0;
          let present = 0;
          let am = 0;
          let pm = 0;
          const rows = members.map((m) => {
            const cell = cellOf(
              m,
              day,
              data.rosterBy[m.emp_id] || {},
              data.leavesBy[m.emp_id] || [],
            );
            const p = data.punchBy[`${m.emp_id}|${day}`] || [];
            if (cell?.t === "shift") {
              working++;
              const h = +cell.in.slice(0, 2);
              if (h >= 4 && h < 12) am++;
              else pm++;
            }
            const late =
              cell?.t === "shift" && p.length
                ? Math.round(
                    (new Date(p[0]).getTime() -
                      new Date(`${day}T${cell.in}`).getTime()) /
                      6e4,
                  )
                : 0;
            if (p.length) present++;
            const started =
              cell?.t === "shift" && `${day}T${cell.in}` <= nowIso;
            return { m, cell, p, started, late };
          });
          return (
            <Card key={b}>
              <Row
                style={{
                  justifyContent: "space-between",
                  marginBottom: space(2),
                }}
              >
                <Text weight="bold" style={{ fontSize: 18 }}>
                  {branchName(b)}
                </Text>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    {tr("br.count", { present, working })}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {tr("br.cover", { am, pm })}
                  </Text>
                </View>
              </Row>
              {rows.map(({ m, cell, p, started, late }, i) => (
                <View
                  key={m.emp_id}
                  style={[styles.row, i > 0 && styles.rowBorder]}
                >
                  <View style={{ flex: 1 }}>
                    <Text weight="bold">{m.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>
                      {cell?.t === "shift"
                        ? `${t12(cell.in)} ${arrow()} ${t12(cell.out)}`
                        : cell
                          ? noteLabel(cell.note) ||
                            tr(
                              cell.t === "leave"
                                ? "cell.leave"
                                : "cell.off_long",
                            )
                          : "—"}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    {p.length ? (
                      <Text
                        weight="bold"
                        style={{ color: colors.success, fontSize: 13 }}
                      >
                        {tr("br.in", { t: t12(p[0].slice(11, 16)) })}
                        {p.length > 1
                          ? ` · ${tr("br.out", { t: t12(p[p.length - 1].slice(11, 16)) })}`
                          : ""}
                      </Text>
                    ) : null}
                    {late > 20 ? (
                      <Text
                        weight="bold"
                        style={{ color: colors.danger, fontSize: 12 }}
                      >
                        {tr("br.late", { n: late })}
                      </Text>
                    ) : null}
                    {!p.length && started ? (
                      <Text
                        weight="bold"
                        style={{ color: colors.danger, fontSize: 13 }}
                      >
                        {tr("br.no_punch")}
                      </Text>
                    ) : null}
                    <Pressable onPress={() => setKudos({ id: m.emp_id, name: m.name })} hitSlop={8} accessibilityLabel={tr("kudos.btn")}>
                      <Ionicons name="heart-outline" size={18} color={colors.danger} />
                    </Pressable>
                    {m.phone ? (
                      <Pressable
                        onPress={() => Linking.openURL(`tel:${m.phone}`)}
                        hitSlop={8}
                        accessibilityLabel={tr("br.call", { name: m.name })}
                      >
                        <Ionicons
                          name="call-outline"
                          size={18}
                          color={colors.primary}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          );
        })
      )}
      <KudosSheet who={kudos} onClose={() => setKudos(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  annBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    backgroundColor: colors.sand,
    borderRadius: radius.lg,
    padding: space(4),
    marginBottom: space(4),
  },
  chip: {
    width: 52,
    height: 58,
    justifyContent: "center",
    paddingVertical: space(2),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: "0 6px 16px rgba(43,74,43,0.3)" },
  pill: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space(2),
    gap: space(3),
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
});
