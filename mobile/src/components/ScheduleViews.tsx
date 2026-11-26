import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { branchName } from "@/lib/branch";
import { Card, Text } from "@/components/ui";
import { noteLabel } from "@/lib/api";
import { dayName, dayShortNames, parse, t12, today } from "@/lib/dates";
import { arrow, isRtl, tr } from "@/lib/i18n";
import type { Cell } from "@/lib/schedule";
import { colors, radius, shadow, space } from "@/lib/theme";

export type DayCell = { d: string; cell: Cell | null };

const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
export function shiftHours(a: string, b: string) {
  let d = mins(b) - mins(a);
  if (d <= 0) d += 1440;
  return d / 60;
}
const hLabel = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(1));
const isAm = (t: string) => +t.slice(0, 2) >= 4 && +t.slice(0, 2) < 12;

/** Colour of a day by what it is: morning shift, evening/night shift, rest, leave. */
export function toneOf(cell: Cell | null) {
  if (cell?.t === "shift") return isAm(cell.in) ? { fg: colors.gold, bg: colors.sand } : { fg: colors.info, bg: colors.infoBg };
  if (cell?.t === "off") return { fg: colors.accent, bg: colors.primarySoft };
  if (cell?.t === "leave") return { fg: colors.success, bg: colors.successBg };
  return { fg: colors.muted, bg: colors.surfaceAlt };
}

/** The week at a glance: total hours, days worked, and one bar per day. */
export function WeekHero({ days }: { days: DayCell[] }) {
  const worked = days.filter((x) => x.cell?.t === "shift");
  const total = worked.reduce((t, x) => t + shiftHours((x.cell as Cell).in, (x.cell as Cell).out), 0);
  const rests = days.filter((x) => x.cell?.t === "off").length;
  const max = Math.max(12, ...worked.map((x) => shiftHours((x.cell as Cell).in, (x.cell as Cell).out)));
  const short = dayShortNames();
  return (
    <Card style={{ padding: space(4) }}>
      <View style={styles.heroTop}>
        <View>
          <Text weight="bold" style={{ fontSize: 34, lineHeight: 38 }}>
            {hLabel(total)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("sch.hours_week")}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: space(2) }}>
          <Stat n={worked.length} label={tr("sch.days_work")} fg={colors.primary} bg={colors.primarySoft} />
          <Stat n={rests} label={tr("sch.days_rest")} fg={colors.accent} bg={colors.surfaceAlt} />
        </View>
      </View>
      <View style={styles.bars}>
        {days.map(({ d, cell }) => {
          const h = cell?.t === "shift" ? shiftHours(cell.in, cell.out) : 0;
          const tone = toneOf(cell);
          const isToday = d === today();
          const dow = parse(d).getDay();
          return (
            <View key={d} style={styles.barCol}>
              <View style={styles.barTrack}>
                <View
                  style={{
                    height: h ? `${Math.max(14, (h / max) * 100)}%` : 8,
                    backgroundColor: h ? tone.fg : tone.bg,
                    borderRadius: 8,
                    opacity: h ? 1 : 0.9,
                  }}
                />
              </View>
              <Text weight={isToday ? "bold" : "regular"} style={{ fontSize: 11, color: isToday ? colors.primary : colors.muted }} numberOfLines={1}>
                {short[dow]}
              </Text>
              <View style={[styles.dayNum, isToday && { backgroundColor: colors.primary }]}>
                <Text weight="bold" style={{ fontSize: 13, color: isToday ? "#fff" : colors.text }}>
                  {+d.slice(8, 10)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function Stat({ n, label, fg, bg }: { n: number; label: string; fg: string; bg: string }) {
  return (
    <View style={{ alignItems: "center", backgroundColor: bg, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, minWidth: 64 }}>
      <Text weight="bold" style={{ fontSize: 20, color: fg, lineHeight: 24 }}>
        {n}
      </Text>
      <Text style={{ fontSize: 11, color: colors.muted }}>{label}</Text>
    </View>
  );
}

/** A day as a row: date, what it is, and (for shifts) where it sits inside the 24 hours. */
export function DayRow({ d, cell, onPress, selected }: { d: string; cell: Cell | null; onPress?: () => void; selected?: boolean }) {
  const isToday = d === today();
  const tone = toneOf(cell);
  const shift = cell?.t === "shift" ? cell : null;
  const icon: React.ComponentProps<typeof Ionicons>["name"] = shift ? (isAm(shift.in) ? "sunny" : "moon") : cell?.t === "off" ? "cafe" : cell?.t === "leave" ? "airplane" : "remove";
  const label = shift ? `${t12(shift.in)} ${arrow()} ${t12(shift.out)}` : cell?.t === "off" ? tr("cell.off_short") : cell?.t === "leave" ? tr("cell.leave") : "—";
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <View style={[styles.row, isToday && { backgroundColor: colors.primarySoft, borderColor: colors.primary }, selected && { borderColor: colors.primary, borderWidth: 2 }]}>
        <View style={[styles.dateTile, isToday && { backgroundColor: colors.primary }]}>
          <Text weight="bold" style={{ fontSize: 19, lineHeight: 22, color: isToday ? "#fff" : colors.text }}>
            {+d.slice(8, 10)}
          </Text>
          <Text style={{ fontSize: 10.5, color: isToday ? "rgba(255,255,255,0.85)" : colors.muted }} numberOfLines={1}>
            {dayName(d)}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name={icon} size={15} color={tone.fg} />
            <Text weight="bold" style={{ fontSize: 15.5, color: shift ? colors.text : tone.fg }}>
              {label}
            </Text>
          </View>
          {shift ? <Track a={shift.in} b={shift.out} color={tone.fg} /> : <View style={[styles.trackBase, { opacity: 0.5 }]} />}
          {cell?.br || (cell?.note && cell.t !== "off") ? (
            <Text style={{ color: colors.muted, fontSize: 12.5 }} numberOfLines={1}>
              {[cell.br ? tr("cell.at", { branch: branchName(cell.br) }) : "", cell.note && cell.t !== "off" ? noteLabel(cell.note) : ""].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
        </View>
        {shift ? (
          <View style={{ alignItems: "center", minWidth: 40 }}>
            <Text weight="bold" style={{ fontSize: 20, lineHeight: 22, color: tone.fg }}>
              {hLabel(shiftHours(shift.in, shift.out))}
            </Text>
            <Text style={{ fontSize: 10.5, color: colors.muted }}>{tr("sch.h")}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** 24-hour strip with the shift painted on it (overnight shifts wrap around midnight). */
function Track({ a, b, color }: { a: string; b: string; color: string }) {
  const s = (mins(a) / 1440) * 100, e = (mins(b) / 1440) * 100;
  const seg = (l: number, w: number) => (
    <View style={[{ position: "absolute", width: `${Math.max(w, 2)}%`, top: 0, bottom: 0, backgroundColor: color, borderRadius: 6 }, (isRtl() ? { right: `${l}%` } : { left: `${l}%` }) as object]} />
  );
  return (
    <View style={styles.trackBase}>
      {e > s ? seg(s, e - s) : (
        <>
          {seg(s, 100 - s)}
          {seg(0, e)}
        </>
      )}
    </View>
  );
}

/** Month as a calendar: one cell per day coloured by what it is; tap a day for details. */
export function MonthGrid({ days, selected, onSelect }: { days: DayCell[]; selected: string; onSelect: (d: string) => void }) {
  const short = dayShortNames();
  const lead = parse(days[0]!.d).getDay();
  const cells: (DayCell | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const rows: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return (
    <Card style={{ padding: space(3) }}>
      <View style={styles.gridRow}>
        {short.map((n, i) => (
          <Text key={i} style={styles.gridHead}>
            {n}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={styles.gridRow}>
          {r.map((x, j) =>
            x ? (
              <Pressable key={j} onPress={() => onSelect(x.d)} style={styles.gridCell} accessibilityRole="button" accessibilityLabel={`${dayName(x.d)} ${+x.d.slice(8, 10)}`}>
                {(() => {
                  const tone = toneOf(x.cell);
                  const on = x.d === selected, td = x.d === today();
                  return (
                    <View style={[styles.gridInner, { backgroundColor: x.cell ? tone.bg : "transparent" }, on && { borderColor: colors.primary, borderWidth: 2 }, td && !on && { borderColor: colors.accent, borderWidth: 1.5 }]}>
                      <Text weight="bold" style={{ fontSize: 15, color: x.cell ? colors.text : colors.muted }}>
                        {+x.d.slice(8, 10)}
                      </Text>
                      {x.cell?.t === "shift" ? (
                        <Text style={{ fontSize: 9.5, color: tone.fg }} numberOfLines={1}>
                          {t12(x.cell.in).replace(":00", "")}
                        </Text>
                      ) : x.cell?.t === "off" ? (
                        <Ionicons name="cafe" size={11} color={tone.fg} />
                      ) : x.cell?.t === "leave" ? (
                        <Ionicons name="airplane" size={11} color={tone.fg} />
                      ) : (
                        <View style={{ height: 11 }} />
                      )}
                    </View>
                  );
                })()}
              </Pressable>
            ) : (
              <View key={j} style={styles.gridCell} />
            ),
          )}
        </View>
      ))}
      <View style={styles.legend}>
        <Legend color={colors.gold} label={tr("sch.leg_am")} />
        <Legend color={colors.info} label={tr("sch.leg_pm")} />
        <Legend color={colors.accent} label={tr("sch.leg_off")} />
        <Legend color={colors.success} label={tr("sch.leg_leave")} />
      </View>
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space(4) },
  bars: { flexDirection: "row", gap: 6, alignItems: "flex-end" },
  barCol: { flex: 1, alignItems: "center", gap: 6 },
  barTrack: { height: 84, width: "100%", justifyContent: "flex-end", backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 3 },
  dayNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(22,41,26,0.05)",
    paddingVertical: space(2) + 2,
    paddingHorizontal: space(3),
    marginBottom: space(2),
    ...shadow.sm,
  },
  dateTile: { width: 50, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceAlt },
  trackBase: { height: 7, borderRadius: 6, backgroundColor: colors.surfaceAlt, overflow: "hidden" },
  gridRow: { flexDirection: "row" },
  gridHead: { flex: 1, textAlign: "center", fontSize: 11.5, color: colors.muted, paddingBottom: 6 },
  gridCell: { flex: 1, aspectRatio: 0.9, padding: 2 },
  gridInner: { flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 1 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space(3), justifyContent: "center", marginTop: space(3) },
});
