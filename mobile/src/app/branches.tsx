import { Ionicons } from "@expo/vector-icons";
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
import { getTeamWeek, noteLabel } from "@/lib/api";
import {
  addDays,
  dayShortNames,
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
                {b || tr("br.all")}
              </Text>
            </Pressable>
          ))}
        </Row>
      ) : null}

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
          const rows = members.map((m) => {
            const cell = cellOf(
              m,
              day,
              data.rosterBy[m.emp_id] || {},
              data.leavesBy[m.emp_id] || [],
            );
            const p = data.punchBy[`${m.emp_id}|${day}`] || [];
            if (cell?.t === "shift") working++;
            if (p.length) present++;
            const started =
              cell?.t === "shift" && `${day}T${cell.in}` <= nowIso;
            return { m, cell, p, started };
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
                  {b}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {tr("br.count", { present, working })}
                </Text>
              </Row>
              {rows.map(({ m, cell, p, started }, i) => (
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
                    ) : started ? (
                      <Text
                        weight="bold"
                        style={{ color: colors.danger, fontSize: 13 }}
                      >
                        {tr("br.no_punch")}
                      </Text>
                    ) : null}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: {
    width: 52,
    height: 58,
    justifyContent: "center",
    paddingVertical: space(2),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary },
  pill: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space(2),
    gap: space(3),
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
});
