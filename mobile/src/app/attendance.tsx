import { router } from "expo-router";
import { Ionicons } from "@/components/Icon";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getAttendance, getDetails, getLeaves, getMyAppPunches, getRoster, noteLabel, type AppPunchRow } from "@/lib/api";
import { analyzeDay, fmtMins, hhmm, type DayAttendance } from "@/lib/attendance";
import { arrow, tr, useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { addMonths, dayName, dayShortNames, monthDays, monthTitle, parse, shortDate, t12, today } from "@/lib/dates";
import { cellOf, type Cell } from "@/lib/schedule";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";
import { haptic, m } from "@/lib/motion";

export default function Attendance() {
  const { profile } = useAuth();
  const { rtl } = useI18n();
  const [month, setMonth] = useState(today().slice(0, 8) + "01");
  const days = monthDays(month);
  const from = days[0];
  const to = days[days.length - 1];

  const [pick, setPick] = useState<string | null>(null);
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [recs, roster, details, leaves, appPunches] = await Promise.all([
      getAttendance(from, to),
      getRoster(from, to),
      getDetails(),
      getLeaves(from, to).catch(() => []),
      getMyAppPunches(from, to).catch(() => [] as AppPunchRow[]),
    ]);
    if (!profile) return null;
    const grace = details?.grace ?? 15;
    const byDay: Record<string, DayAttendance> = {};
    for (const r of recs) byDay[r.d] = analyzeDay(profile, r, roster, grace);
    const cells: Record<string, Cell | null> = {};
    for (const d of days) cells[d] = cellOf(profile, d, roster, leaves);
    const list = Object.values(byDay).sort((a, b) => (a.d < b.d ? 1 : -1));
    const raw: Record<string, string[]> = {};
    for (const r of recs) raw[r.d] = [...(r.punches || [])].sort();
    const app: Record<string, AppPunchRow[]> = {};
    for (const a of appPunches) (app[a.d] ??= []).push(a);
    return { byDay, cells, list, raw, app };
  }, [from, to, profile]);

  const sum = (data?.list || []).reduce(
    (a, x) => ({
      days: a.days + (x.inT || x.outT ? 1 : 0),
      lateDays: a.lateDays + (x.over > 0 ? 1 : 0),
      over: a.over + x.over,
      early: a.early + x.early,
      work: a.work + x.work,
    }),
    { days: 0, lateDays: 0, over: 0, early: 0, work: 0 },
  );
  const isCurrent = month.slice(0, 7) === today().slice(0, 7);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Row style={{ justifyContent: "space-between", marginBottom: space(4) }}>
        <Pressable accessibilityLabel={tr("att.prev")} style={styles.nav} onPress={() => setMonth(addMonths(month, -1))}>
          <Ionicons name={rtl ? "chevron-forward" : "chevron-back"} size={24} color={colors.primary} />
        </Pressable>
        <Text weight="bold" style={{ fontSize: 18 }}>
          {monthTitle(month)}
        </Text>
        <Pressable
          accessibilityLabel={tr("att.next")}
          disabled={isCurrent}
          style={[styles.nav, isCurrent && { opacity: 0.3 }]}
          onPress={() => setMonth(addMonths(month, 1))}
        >
          <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={24} color={colors.primary} />
        </Pressable>
      </Row>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : (
        <>
          <Calendar days={days} data={data} sel={pick} onSel={setPick} />
          {pick ? <DayDetail key={pick} d={pick} x={data.byDay[pick]} cell={data.cells[pick]} raw={data.raw[pick] || []} app={data.app[pick] || []} /> : null}
          <View style={styles.stats}>
            <Stat n={String(sum.days)} label={tr("att.days")} />
            <Stat n={String(sum.lateDays)} label={tr("att.late_days")} warn={sum.lateDays > 0} />
            <Stat n={sum.over ? fmtMins(sum.over) : "0"} label={tr("att.total_late")} warn={sum.over > 0} />
            <Stat n={sum.early ? fmtMins(sum.early) : "0"} label={tr("att.early")} warn={sum.early > 0} />
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(3) }}>
            {tr("att.note")}
          </Text>
          {!data.list.length ? (
            <Empty icon="finger-print-outline" title={tr("att.empty_title")} hint={tr("att.empty_hint")} action={{ title: tr("pr.title"), icon: "create-outline", onPress: () => router.push("/punch-request") }} />
          ) : (
            data.list.map((x) => <DayCard key={x.d} x={x} />)
          )}
        </>
      )}
    </Screen>
  );
}


type Kind = "ok" | "late" | "absent" | "off" | "leave" | "none" | "future";
const KIND: Record<Kind, { bar: string; key: string }> = {
  ok: { bar: colors.success, key: "att.k_ok" },
  late: { bar: "#D9822B", key: "att.k_late" },
  absent: { bar: colors.danger, key: "att.k_absent" },
  off: { bar: colors.text, key: "att.k_off" },
  leave: { bar: colors.info, key: "att.k_leave" },
  none: { bar: "transparent", key: "" },
  future: { bar: "transparent", key: "" },
};

function kindOf(d: string, x: DayAttendance | undefined, cell: Cell | null): Kind {
  if (cell?.t === "off") return "off";
  if (cell?.t === "leave") return "leave";
  if (x && (x.inT || x.outT)) {
    const bad = x.over > 0 || x.early > 0 || x.flags.some((f) => f === "att.flag_missing_in" || f === "att.flag_missing_out");
    return bad ? "late" : "ok";
  }
  if (d > today()) return "future";
  if (d === today()) return "none";
  if (cell?.t === "shift") return "absent";
  return "none";
}

type CalData = { byDay: Record<string, DayAttendance>; cells: Record<string, Cell | null> };

function Calendar({ days, data, sel, onSel }: { days: string[]; data: CalData; sel: string | null; onSel: (d: string | null) => void }) {
  const lead = parse(days[0]).getDay();
  const slots: (string | null)[] = [...Array(lead).fill(null), ...days];
  while (slots.length % 7) slots.push(null);
  const t = today();
  const used = new Set<Kind>();
  const kinds: Record<string, Kind> = {};
  for (const d of days) {
    const k = kindOf(d, data.byDay[d], data.cells[d]);
    kinds[d] = k;
    if (KIND[k].key) used.add(k);
  }
  return (
    <Card style={{ paddingHorizontal: space(2) }}>
      <View style={styles.week}>
        {dayShortNames().map((n) => (
          <Text key={n} numberOfLines={1} style={styles.wd}>
            {n}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {slots.map((d, i) =>
          d ? (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${dayName(d)} ${shortDate(d)}${KIND[kinds[d]].key ? " · " + tr(KIND[kinds[d]].key as never) : ""}`}
              {...m("press")}
              onPress={() => {
                haptic(5);
                onSel(sel === d ? null : d);
              }}
              style={styles.slot}
            >
              <View {...m("tile")} style={[styles.cell, { animationDelay: `${i * 14}ms` } as object, sel === d && styles.cellSel, kinds[d] === "future" && { opacity: 0.55 }]}>
                <View style={[styles.bar, { backgroundColor: KIND[kinds[d]].bar }]} />
                <View style={[styles.num, d === t && styles.numToday]}>
                  <Text weight={d === t ? "bold" : "medium"} style={{ fontSize: 15, color: d === t ? "#fff" : colors.text }}>
                    {parse(d).getDate()}
                  </Text>
                </View>
              </View>
            </Pressable>
          ) : (
            <View key={"e" + i} style={styles.slot} />
          ),
        )}
      </View>
      {used.size ? (
        <View style={styles.legend}>
          {(["ok", "late", "absent", "off", "leave"] as Kind[])
            .filter((k) => used.has(k))
            .map((k) => (
              <View key={k} style={styles.legItem}>
                <View style={[styles.legDot, { backgroundColor: KIND[k].bar }]} />
                <Text style={{ fontSize: 12, color: colors.muted }}>{tr(KIND[k].key as never)}</Text>
              </View>
            ))}
        </View>
      ) : null}
    </Card>
  );
}

function Box({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.box}>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
      {children}
    </View>
  );
}

function DayDetail({ d, x, cell, raw, app }: { d: string; x?: DayAttendance; cell: Cell | null; raw: string[]; app: AppPunchRow[] }) {
  const k = kindOf(d, x, cell);
  const shift = x?.shift ?? (cell?.t === "shift" ? { in: cell.in, out: cell.out } : null);
  const big = (v: string, c: string = colors.text) => (
    <Text weight="bold" style={{ fontSize: 20, color: c, marginTop: 4 }}>
      {v}
    </Text>
  );
  return (
    <Card style={{ borderColor: KIND[k].bar === "transparent" ? colors.border : KIND[k].bar, borderWidth: 1.5 }}>
      <Row style={{ justifyContent: "space-between", marginBottom: space(3) }}>
        <View>
          <Text weight="bold" style={{ fontSize: 17 }}>
            {dayName(d)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{shortDate(d)}</Text>
        </View>
        {KIND[k].key ? (
          <View style={[styles.tag, { backgroundColor: KIND[k].bar }]}>
            <Text weight="bold" style={{ color: "#fff", fontSize: 12 }}>
              {tr(KIND[k].key as never)}
            </Text>
          </View>
        ) : null}
      </Row>
      {cell?.t === "off" || cell?.t === "leave" ? (
        <Text style={{ color: colors.muted }}>{cell.t === "off" ? tr("cell.off_long") : `${tr("cell.leave")}${cell.note ? " · " + noteLabel(cell.note) : ""}`}</Text>
      ) : (
        <>
          {shift ? (
            <View style={styles.shiftBar}>
              <Ionicons name="time-outline" size={18} color={colors.primary} />
              <Text weight="bold" style={{ color: colors.primary }}>
                {t12(shift.in)} — {t12(shift.out)}
              </Text>
            </View>
          ) : null}
          <View style={styles.boxes}>
            <Box label={tr("att.first_in")}>{big(hhmm(x?.inT ?? null), x?.over ? colors.warning : colors.text)}</Box>
            <Box label={tr("att.last_out")}>{big(hhmm(x?.outT ?? null), x?.early ? colors.warning : colors.text)}</Box>
            <Box label={tr("att.worked")}>{big(x?.work ? fmtMins(x.work) : "—")}</Box>
            <Box label={tr("att.diff")}>
              {big(x && (x.over || x.early) ? fmtMins(x.over + x.early) : "—", x && (x.over || x.early) ? colors.danger : colors.text)}
            </Box>
          </View>
          <PunchList raw={raw} app={app} />
          {x ? (
            <Row style={{ flexWrap: "wrap", marginTop: space(2) }}>
              {x.over > 0 ? <Pill text={tr("att.late", { x: fmtMins(x.over) })} warn /> : null}
              {x.early > 0 ? <Pill text={tr("att.early_x", { x: fmtMins(x.early) })} warn /> : null}
              {x.manual ? <Pill text={tr("att.manual")} /> : null}
              {x.flags.map((f) => (
                <Pill key={f} text={tr(f)} warn={!f.endsWith("_ok")} />
              ))}
            </Row>
          ) : k === "absent" ? (
            <Text style={{ color: colors.danger, marginTop: space(2) }}>{tr("att.no_record")}</Text>
          ) : null}
        </>
      )}
    </Card>
  );
}

const KIND_COLOR = { in: "#2F7A52", out: "#D9822B", break_start: "#B9862C", break_end: "#B9862C" } as const;
const KIND_KEY = { in: "pu.tl_in", out: "pu.tl_out", break_start: "att.k_bs", break_end: "att.k_be" } as const;

/** Every punch of the day: time, type, where it came from, and (for app punches) whether it was inside the branch range. */
function PunchList({ raw, app }: { raw: string[]; app: AppPunchRow[] }) {
  if (!raw.length) return null;
  const byTs = new Map(app.map((a) => [a.local_ts.slice(0, 16), a]));
  const rows = raw.map((ts, i) => {
    const a = byTs.get(ts.slice(0, 16));
    const kind = a?.kind ?? (i === 0 ? "in" : i === raw.length - 1 ? "out" : "break_start");
    return { ts, a, kind: kind as keyof typeof KIND_COLOR };
  });
  return (
    <View style={{ marginTop: space(3) }}>
      <Text weight="bold" style={{ marginBottom: space(2) }}>
        {tr("att.punches_title", { n: rows.length })}
      </Text>
      {rows.map(({ ts, a, kind }, i) => (
        <View key={ts + i} style={styles.pRow}>
          <View style={{ alignItems: "center" }}>
            <View style={[styles.dot, { backgroundColor: KIND_COLOR[kind] }]} />
            {i < rows.length - 1 ? <View style={styles.line} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: space(3) }}>
            <Row style={{ gap: space(2), flexWrap: "wrap" }}>
              <Text weight="bold" style={{ fontSize: 17 }}>
                {hhmm(new Date(ts))}
              </Text>
              <View style={[styles.pTag, { backgroundColor: KIND_COLOR[kind] + "22" }]}>
                <Text weight="bold" style={{ fontSize: 12, color: KIND_COLOR[kind] }}>
                  {tr(KIND_KEY[kind])}
                </Text>
              </View>
              <View style={[styles.pTag, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name={a ? "phone-portrait-outline" : "finger-print"} size={12} color={colors.muted} />
                <Text style={{ fontSize: 12, color: colors.muted }}>{tr(a ? "att.src_app" : "att.src_device")}</Text>
              </View>
            </Row>
            {a && a.distance != null ? (
              <Row style={{ gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                <Ionicons name="location" size={14} color={a.distance <= a.radius ? colors.success : colors.danger} />
                <Text style={{ fontSize: 13, color: a.distance <= a.radius ? colors.success : colors.danger }}>
                  {tr(a.distance <= a.radius ? "att.in_range" : "att.out_range", { d: Math.round(a.distance) })}
                </Text>
                {a.lat != null && a.lng != null ? (
                  <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`https://maps.google.com/?q=${a.lat},${a.lng}`)}>
                    <Text weight="medium" style={{ fontSize: 13, color: colors.info, textDecorationLine: "underline" }}>
                      {tr("att.show_map")}
                    </Text>
                  </Pressable>
                ) : null}
              </Row>
            ) : null}
            {a?.device ? <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{tr("att.phone", { d: a.device })}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function Stat({ n, label, warn }: { n: string; label: string; warn?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text weight="bold" style={{ fontSize: 20, color: warn ? colors.warning : colors.text }}>
        {n}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

function DayCard({ x }: { x: DayAttendance }) {
  return (
    <Card>
      <Row style={{ justifyContent: "space-between", marginBottom: space(2) }}>
        <View>
          <Text weight="bold">{dayName(x.d)}</Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{shortDate(x.d)}</Text>
        </View>
        {x.shift ? (
          <Text style={{ color: colors.muted, fontSize: 14 }}>
            {tr("att.shift", { a: t12(x.shift.in), arrow: arrow(), b: t12(x.shift.out) })}
          </Text>
        ) : null}
      </Row>
      <Row style={{ gap: space(4) }}>
        <Text>{tr("att.in", { t: hhmm(x.inT) })}</Text>
        <Text>{tr("att.out", { t: hhmm(x.outT) })}</Text>
        {x.work > 0 ? <Text style={{ color: colors.muted }}>{fmtMins(x.work)}</Text> : null}
      </Row>
      <Row style={{ flexWrap: "wrap", marginTop: space(2) }}>
        {x.over > 0 ? <Pill text={tr("att.late", { x: fmtMins(x.over) })} warn /> : null}
        {x.early > 0 ? <Pill text={tr("att.early_x", { x: fmtMins(x.early) })} warn /> : null}
        {x.manual ? <Pill text={tr("att.manual")} /> : null}
        {x.flags.map((f) => (
          <Pill key={f} text={tr(f)} warn={!f.endsWith("_ok")} />
        ))}
        {x.over === 0 && x.early === 0 && !x.flags.length && x.inT && x.outT ? <Pill text={tr("att.regular")} ok /> : null}
      </Row>
    </Card>
  );
}

function Pill({ text, warn, ok }: { text: string; warn?: boolean; ok?: boolean }) {
  const fg = ok ? colors.success : warn ? colors.warning : colors.info;
  const bg = ok ? colors.successBg : warn ? colors.warningBg : colors.infoBg;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text weight="medium" style={{ color: fg, fontSize: 13 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pRow: { flexDirection: "row", gap: space(3) },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 5 },
  line: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  pTag: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  week: { flexDirection: "row", marginBottom: space(1) },
  wd: { width: `${100 / 7}%`, textAlign: "center", color: colors.muted, fontSize: 11 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  slot: { width: `${100 / 7}%`, padding: 3 },
  cell: { height: 48, borderRadius: 10, backgroundColor: colors.surfaceAlt, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  cellSel: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  bar: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },
  num: { minWidth: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", marginTop: 3 },
  numToday: { backgroundColor: colors.primary },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space(3), marginTop: space(3), paddingHorizontal: space(2) },
  legItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legDot: { width: 10, height: 10, borderRadius: 3 },
  tag: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  shiftBar: { flexDirection: "row", alignItems: "center", gap: space(2), backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: space(3), marginBottom: space(3) },
  boxes: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  box: { flexGrow: 1, flexBasis: "45%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space(3) },
  nav: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(2) },
  stat: {
    flexGrow: 1,
    flexBasis: "45%",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(3),
  },
});
