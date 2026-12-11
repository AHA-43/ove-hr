import { Ionicons } from "@/components/Icon";
import { branchName } from "@/lib/branch";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, CountUp, ErrorState, IconCircle, ListRow, Loading, Section, Text } from "@/components/ui";
import { InstallHint } from "@/components/InstallHint";
import { PushCard } from "@/components/PushCard";
import { QuickRow, QuickTile } from "@/components/QuickTile";
import {
  getAnnouncements,
  getDetails,
  getLeaveRequests,
  getLeaves,
  getMyBranchGeo,
  getNotifications,
  getRoster,
  isBranchManager,
  noteLabel,
  type Announcement,
} from "@/lib/api";
import { AnnouncementsCard } from "@/components/Announcements";
import { arrow, getLang, isRtl, tr } from "@/lib/i18n";
import { pickGreeting } from "@/lib/greetings";
import { alertsOf, toneOf } from "@/lib/documents";
import { useAuth } from "@/lib/auth";
import { addDays, dayName, dayShortNames, hijriDate, longDate, parse, shortDate, t12, today } from "@/lib/dates";
import { cellOf, type Cell } from "@/lib/schedule";
import { colors, gradients, radius, shadow, space, TABBAR_SPACE } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";
import { haptic, m } from "@/lib/motion";
import { usePullCup } from "@/components/PullCup";
import { Celebrate } from "@/components/Celebrate";
import { MonthSummary } from "@/components/MonthSummary";
import { PunchCard } from "@/components/PunchCard";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const MARK = require("../../../assets/brand/ove-mark.png");

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Start/end of a shift on day d; an end at or before the start rolls over to the next day. */
function span(d: string, cell: Cell) {
  const at = (hm: string) => {
    const x = parse(d);
    x.setHours(+hm.slice(0, 2), +hm.slice(3, 5), 0, 0);
    return x;
  };
  const s = at(cell.in);
  let e = at(cell.out);
  if (e <= s) e = new Date(e.getTime() + 864e5);
  return [s, e] as const;
}

function dur(ms: number) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return tr("unit.min", { n: m });
  if (!m) return tr("unit.hour", { n: h });
  return tr("unit.hour_min", { h, m });
}

const hoursOf = (a: string, b: string) => {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  let d = m(b) - m(a);
  if (d <= 0) d += 1440;
  const h = d / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
};
const isAM = (c: Cell) => +c.in.slice(0, 2) >= 4 && +c.in.slice(0, 2) < 12;

export default function Home() {
  const { profile, refreshProfile } = useAuth();
  const pullRefresh = () => {
    void refreshProfile();
    refresh();
  };
  const insets = useSafeAreaInsets();
  const now = useNow();
  const [more, setMore] = useState(false);
  const [sel, setSel] = useState(1);
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const d = today();
    const from = addDays(d, -1);
    const to = addDays(d, 6);
    const [roster, leaves, reqs, notes, details, manager, news] = await Promise.all([
      getRoster(from, to),
      getLeaves(from, to),
      getLeaveRequests(),
      getNotifications(),
      getDetails().catch(() => null), // optional: works before the phase-2 database step too
      isBranchManager().catch(() => false),
      getAnnouncements().catch(() => [] as Announcement[]),
    ]);
    const days = Array.from({ length: 8 }, (_, i) => addDays(from, i));
    return {
      cells: days.map((x) => ({ d: x, cell: profile ? cellOf(profile, x, roster, leaves) : null })),
      pending: reqs.filter((r) => r.status === "pending").length,
      unread: notes.filter((n) => !n.read_at).length,
      notes,
      docAlerts: alertsOf(details),
      manager,
      news,
    };
  }, [profile]);

  const geo = useAsync(() => getMyBranchGeo().catch(() => null));
  const pc = usePullCup(pullRefresh, refreshing);
  const first = profile?.name.split(" ")[0] ?? "";
  const lang = getLang();
  // A new hello each time the app opens (never the one shown just before); see lib/greetings.
  const hello = useMemo(() => pickGreeting(lang, first), [lang, first]);

  return (
    <View style={styles.root}>
      <ScrollView
        ref={pc.ref}
        contentContainerStyle={{ paddingBottom: TABBAR_SPACE }}
        refreshControl={Platform.OS !== "web" ? <RefreshControl refreshing={refreshing} onRefresh={pullRefresh} tintColor={colors.onPrimary} /> : undefined}
      >
        {pc.indicator ? <View style={{ backgroundColor: colors.bg }}>{pc.indicator}</View> : null}
        <LinearGradient
          colors={gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + space(4) }]}
        >
          <View {...m("float")} style={[styles.orb, { width: 260, height: 260, top: -90, end: -70 }]} />
          <View {...m("float2")} style={[styles.orb, { width: 160, height: 160, bottom: -40, start: -50, opacity: 0.5 }]} />
          <View style={styles.inner}>
            <View style={styles.heroTop}>
              <Image source={MARK} style={styles.mark} resizeMode="contain" accessibilityLabel="OVE" />
              <View style={{ flexDirection: "row", gap: space(2) }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr("tabs.notifications")}
                  onPress={() => router.navigate("/(tabs)/notifications")}
                  style={styles.glassBtn}
                >
                  <View {...(data?.unread ? m("ring") : {})}>
                    <Ionicons name="notifications-outline" size={22} color="#fff" />
                  </View>
                  {data?.unread ? <View style={styles.dot} /> : null}
                </Pressable>
              </View>
            </View>
            <Text style={styles.heroDate}>
              {longDate(today())}
              {hijriDate(today()) ? `  ·  ${hijriDate(today())}` : ""}
            </Text>
            <Text weight="bold" style={styles.heroHello}>
              {hello.split(" ").map((w, i) => (
                <Text key={i} weight="bold" {...m("word")} style={{ color: "#fff", fontSize: 28, lineHeight: 40, animationDelay: `${i * 90}ms` } as object}>
                  {i ? "\u00A0" : ""}
                  {w}
                </Text>
              ))}
            </Text>
            {profile?.branch ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={tr("home.open_branch", { branch: branchName(profile.branch) })}
                disabled={!geo.data}
                onPress={() => {
                  // Opens the branch in Maps with directions from where the employee is.
                  if (geo.data && typeof window !== "undefined")
                    window.open(`https://www.google.com/maps/dir/?api=1&destination=${geo.data.lat},${geo.data.lng}`, "_blank");
                }}
                style={styles.branchChip}
              >
                <Ionicons name="location" size={14} color={colors.olive} />
                <Text weight="medium" style={{ color: "#fff", fontSize: 13 }}>
                  {branchName(profile.branch)}
                </Text>
                {geo.data ? <Ionicons name="navigate-outline" size={14} color="#fff" /> : null}
              </Pressable>
            ) : null}
          </View>
        </LinearGradient>

        <View style={[styles.inner, styles.body]}>
          {loading ? (
            <Card style={{ marginTop: -64 }}>
              <Loading />
            </Card>
          ) : error || !data ? (
            <Card style={{ marginTop: -64 }}>
              <ErrorState error={error} onRetry={retry} />
            </Card>
          ) : (
            <>
              <Celebrate notes={data.notes} />
              <Ticket yesterday={data.cells[0]} today={data.cells[1]} now={now} />
              <PunchCard />

              {data.docAlerts.map((a) => {
                const tone = toneOf(a.level);
                return (
                  <Card key={a.label} style={{ backgroundColor: tone.bg, borderColor: tone.bg, flexDirection: "row", gap: space(3) }}>
                    <IconCircle name="document-text" color={tone.fg} bg="rgba(255,255,255,0.6)" />
                    <View style={{ flex: 1 }}>
                      <Text weight="bold" style={{ color: tone.fg }}>
                        {a.label}: {a.text}
                      </Text>
                      <Text style={{ color: tone.fg, fontSize: 14 }}>{tr("home.doc_hint")}</Text>
                    </View>
                  </Card>
                );
              })}

              <Section title={tr("home.quick")} />
              <QuickRow>
                <QuickTile icon="airplane" label={tr("home.q_leave")} tint={colors.successBg} fg={colors.success} to="/leave-new" />
                <QuickTile icon="cash" label={tr("home.q_adv")} tint={colors.sand} fg={colors.gold} to="/advance-new" />
                <QuickTile icon="swap-horizontal" label={tr("home.q_swap")} tint={colors.infoBg} fg={colors.info} to="/swap-new" />
                <QuickTile icon="finger-print" label={tr("home.q_att")} tint={colors.primarySoft} fg={colors.primary} to="/attendance" />
              </QuickRow>

              <AnnouncementsCard list={data.news} />
              <PushCard />

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: more }}
                onPress={() => {
                  haptic();
                  setMore(!more);
                }}
                {...m("press")}
                style={styles.moreBtn}
              >
                <Text weight="bold" style={{ color: colors.primary, fontSize: 15 }}>
                  {more ? tr("home.less") : tr("home.more")}
                </Text>
                <Ionicons name={more ? "chevron-up" : "chevron-down"} size={20} color={colors.primary} />
              </Pressable>
              {more ? (
                <View {...m("expand")}>
                  <MonthSummary />
              <Section title={tr("home.week")} action={tr("home.see_all")} onAction={() => router.navigate("/(tabs)/schedule")} />
              <Week cells={data.cells.slice(1)} sel={sel} onSel={setSel} />

              <View style={styles.stats}>
                <Stat
                  icon="hourglass"
                  n={data.pending}
                  label={tr("home.pending")}
                  fg={colors.warning}
                  bg={colors.warningBg}
                  onPress={() => router.navigate("/(tabs)/leave")}
                />
                <Stat
                  icon="notifications"
                  n={data.unread}
                  label={tr("home.unread")}
                  fg={colors.info}
                  bg={colors.infoBg}
                  onPress={() => router.navigate("/(tabs)/notifications")}
                />
              </View>

              <Card style={{ paddingVertical: space(1) }}>
                {data.manager ? (
                  <ListRow
                    first
                    icon="business"
                    label={tr("prof.btn_branches")}
                    tone={{ fg: colors.primary, bg: colors.primarySoft }}
                    onPress={() => router.push("/branches")}
                  />
                ) : null}
                <ListRow
                  first={!data.manager}
                  icon="shield-checkmark"
                  label={tr("home.btn_pen")}
                  onPress={() => router.push("/penalties")}
                />
              </Card>
                </View>
              ) : null}
              <InstallHint />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Ticket({ yesterday, today: td, now }: { yesterday: { d: string; cell: Cell | null }; today: { d: string; cell: Cell | null }; now: Date }) {
  // A night shift that started yesterday and is still running counts as the current shift.
  let d = td.d;
  let cell = td.cell;
  let overnight = false;
  if (yesterday.cell?.t === "shift" && yesterday.cell.in && yesterday.cell.out) {
    const [s, e] = span(yesterday.d, yesterday.cell);
    if (now >= s && now < e) {
      d = yesterday.d;
      cell = yesterday.cell;
      overnight = true;
    }
  }

  if (cell?.t !== "shift" || !cell.in || !cell.out) {
    const off = cell?.t === "off";
    const leave = cell?.t === "leave";
    const icon: IconName = off ? "cafe" : leave ? "airplane" : "help-circle";
    return (
      <View {...m("card")} style={[styles.ticket, { flexDirection: "row", alignItems: "center", gap: space(4) }]}>
        <IconCircle name={icon} size={56} color={colors.gold} bg={colors.sand} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{tr("home.your_shift")}</Text>
          <Text weight="bold" style={{ fontSize: 20, marginTop: 2 }}>
            {off ? tr("home.off_msg") : leave ? tr("home.leave_msg") : tr("cell.none")}
          </Text>
          {leave && cell?.note ? <Text style={{ color: colors.muted, marginTop: 2 }}>{noteLabel(cell.note)}</Text> : null}
        </View>
      </View>
    );
  }

  const [s, e] = span(d, cell);
  const total = e.getTime() - s.getTime();
  const live = now >= s && now < e;
  const done = now >= e;
  const pct = live ? Math.min(1, (now.getTime() - s.getTime()) / total) : done ? 1 : 0;
  const status = live
    ? { text: tr("home.live"), fg: colors.success, bg: colors.successBg, icon: "radio-button-on" as IconName }
    : done
      ? { text: tr("home.ended"), fg: colors.muted, bg: colors.surfaceAlt, icon: "checkmark-done" as IconName }
      : { text: tr("home.upcoming"), fg: colors.gold, bg: colors.sand, icon: "time" as IconName };
  const line = live
    ? tr("home.left", { t: dur(e.getTime() - now.getTime()) })
    : done
      ? tr("home.done")
      : tr("home.starts_in", { t: dur(s.getTime() - now.getTime()) });

  return (
    <View {...m("card")} style={styles.ticket}>
      <View style={styles.rowBetween}>
        <Text style={{ color: colors.muted, fontSize: 14 }}>{overnight ? tr("home.overnight") : tr("home.your_shift")}</Text>
        <View style={[styles.chip, { backgroundColor: status.bg }]}>
          <Ionicons name={status.icon} size={13} color={status.fg} />
          <Text weight="bold" style={{ color: status.fg, fontSize: 12 }}>
            {status.text}
          </Text>
        </View>
      </View>

      <View style={[styles.rowBetween, { marginTop: space(4), alignItems: "flex-end" }]}>
        <View>
          <Text style={styles.timeLabel}>{tr("home.in")}</Text>
          <Text weight="bold" style={styles.time}>
            {t12(cell.in)}
          </Text>
        </View>
        <View style={styles.track}>
          <View style={styles.trackLine} />
          <View style={styles.trackIcon}>
            <Ionicons name={isAM(cell) ? "sunny" : "moon"} size={16} color={colors.gold} />
          </View>
          <Text style={styles.trackDur}>{dur(total)}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.timeLabel}>{tr("home.out")}</Text>
          <Text weight="bold" style={styles.time}>
            {t12(cell.out)}
          </Text>
        </View>
      </View>

      {live ? <LiveClock from={s} /> : null}

      <View style={styles.perf}>
        <View style={[styles.notch, { marginStart: -11 }]} />
        {Array.from({ length: 16 }, (_, i) => (
          <View key={i} style={styles.perfDot} />
        ))}
        <View style={[styles.notch, { marginEnd: -11 }]} />
      </View>

      <DayTrack s={s} e={e} now={now} live={live} done={done} />
      <View style={[styles.rowBetween, { marginTop: space(2) }]}>
        <Text weight="medium" style={{ color: live ? colors.success : colors.text, fontSize: 14, flexShrink: 1 }}>
          {line}
        </Text>
        {cell.br ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            {tr("cell.at", { branch: branchName(cell.br) })}
          </Text>
        ) : null}
      </View>
      {cell.note ? <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{noteLabel(cell.note)}</Text> : null}
    </View>
  );
}

/** The whole day as a strip (midnight to midnight) with the shift painted on it and a marker for "now". */
function DayTrack({ s, e, now, live, done }: { s: Date; e: Date; now: Date; live: boolean; done: boolean }) {
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const pos = (t: number) => Math.min(100, Math.max(0, ((t - day0) / 86_400_000) * 100));
  const l = pos(s.getTime()), r = pos(e.getTime());
  const nowAt = pos(now.getTime());
  const tone = done ? colors.accent : live ? colors.primary : colors.gold;
  const side = (v: number) => (isRtl() ? { right: `${v}%` } : { left: `${v}%` }) as object; // midnight is at the reading start
  const lab = (h: number) => t12(`${String(h % 24).padStart(2, "0")}:00`).replace(":00", "");
  return (
    <View>
      <View style={styles.dayTrack}>
        <View style={[{ position: "absolute", top: 0, bottom: 0, width: `${Math.max(r - l, 2)}%`, backgroundColor: tone, borderRadius: 7, opacity: done ? 0.55 : 1 }, side(l)]} />
        <View style={[styles.nowMark, side(Math.min(98, Math.max(0, nowAt - 0.5)))]} />
      </View>
      <View style={styles.rowBetween}>
        {[0, 6, 12, 18, 24].map((h) => (
          <Text key={h} style={{ fontSize: 10.5, color: colors.muted }}>
            {lab(h)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Ticking "on shift for HH:MM:SS" counter, shown while the shift is running. */
function LiveClock({ from }: { from: Date }) {
  const now = useNow(1000);
  const sec = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <View style={styles.live} accessibilityLiveRegion="polite">
      <View {...m("glow")} style={styles.liveDot} />
      <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("home.on_shift_for")}</Text>
      <Text weight="bold" style={styles.liveNum} {...m("num")}>
        {p(Math.floor(sec / 3600))}:{p(Math.floor(sec / 60) % 60)}:{p(sec % 60)}
      </Text>
    </View>
  );
}

function Week({ cells, sel, onSel }: { cells: { d: string; cell: Cell | null }[]; sel: number; onSel: (i: number) => void }) {
  const short = dayShortNames();
  const cur = cells[sel];
  let detail = tr("cell.none");
  if (cur?.cell?.t === "shift") detail = `${t12(cur.cell.in)} ${arrow()} ${t12(cur.cell.out)}`;
  else if (cur?.cell?.t === "off") detail = tr("cell.off_long");
  else if (cur?.cell?.t === "leave") detail = tr("cell.leave");
  return (
    <Card style={{ paddingHorizontal: space(3) }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {cells.map(({ d, cell }, i) => {
          const on = i === sel;
          const isToday = i === 0;
          const ic: IconName =
            cell?.t === "shift" ? (isAM(cell) ? "sunny" : "moon") : cell?.t === "off" ? "cafe" : cell?.t === "leave" ? "airplane" : "remove";
          const icColor = on ? colors.olive : cell?.t === "shift" ? (isAM(cell) ? colors.gold : colors.info) : colors.muted;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${dayName(d)} ${shortDate(d)}`}
              {...m("press")}
              onPress={() => {
                haptic(5);
                onSel(i);
              }}
              style={[styles.day, on && styles.dayOn, !on && isToday && styles.dayToday]}
            >
              <Text weight="medium" numberOfLines={1} style={{ fontSize: 11, color: on ? "rgba(255,255,255,0.8)" : colors.muted }}>
                {short[parse(d).getDay()]}
              </Text>
              <Text weight="bold" style={{ fontSize: 18, color: on ? "#fff" : colors.text, marginVertical: 2 }}>
                {parse(d).getDate()}
              </Text>
              <Ionicons name={ic} size={14} color={icColor} />
              <Text style={{ fontSize: 10.5, marginTop: 2, color: on ? "rgba(255,255,255,0.8)" : colors.muted }}>
                {cell?.t === "shift" ? `${hoursOf(cell.in, cell.out)}${tr("sch.h")}` : " "}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {cur ? (
        <View style={styles.weekDetail}>
          <Text style={{ color: colors.muted, fontSize: 14 }}>
            {sel === 0 ? tr("home.today") : sel === 1 ? tr("home.tomorrow") : dayName(cur.d)} · {shortDate(cur.d)}
          </Text>
          <Text weight="bold" style={{ fontSize: 16 }}>
            {detail}
          </Text>
        </View>
      ) : null}
      {cur?.cell?.br ? <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center" }}>{tr("cell.at", { branch: branchName(cur.cell.br) })}</Text> : null}
    </Card>
  );
}

function Stat({ icon, n, label, fg, bg, onPress }: { icon: IconName; n: number; label: string; fg: string; bg: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...m("card press")}
      accessibilityLabel={`${label}: ${n}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={styles.stat}
    >
      <IconCircle name={icon} size={40} color={fg} bg={bg} />
      <CountUp value={n} style={{ fontSize: 28, marginTop: space(2) }} />
      <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  moreBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 52, marginVertical: space(2), borderRadius: radius.lg, backgroundColor: colors.primarySoft },
  root: { flex: 1, backgroundColor: colors.bg },
  inner: { width: "100%", maxWidth: 640, alignSelf: "center" },
  hero: {
    paddingHorizontal: space(5),
    paddingBottom: 92,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: "hidden",
  },
  orb: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(169,183,138,0.14)" },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space(5) },
  mark: { width: 70, height: 31 },
  glassBtn: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    top: 9,
    end: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#F0B35B",
    borderWidth: 2,
    borderColor: "#20391F",
  },
  heroDate: { color: "rgba(255,255,255,0.7)", fontSize: 14 },
  heroHello: { color: "#fff", fontSize: 28, lineHeight: 40, marginTop: 2 },
  branchChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginTop: space(3),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  body: { paddingHorizontal: space(5) },
  ticket: {
    marginTop: -64,
    backgroundColor: colors.surface,
    borderRadius: 26,
    padding: space(5),
    marginBottom: space(3),
    ...shadow.lg,
  },
  dayTrack: { height: 12, borderRadius: 8, backgroundColor: colors.surfaceAlt, marginTop: space(1), marginBottom: 4, overflow: "visible" },
  nowMark: { position: "absolute", top: -5, width: 4, height: 22, borderRadius: 3, backgroundColor: colors.gold },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space(2) },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  timeLabel: { color: colors.muted, fontSize: 12 },
  time: { fontSize: 26, lineHeight: 34, color: colors.text },
  track: { flex: 1, alignItems: "center", marginHorizontal: space(2), marginBottom: 6 },
  trackLine: { position: "absolute", top: 15, left: 0, right: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.border },
  trackIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.sand,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
  },
  trackDur: { color: colors.muted, fontSize: 12, marginTop: 2 },
  live: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(2), marginTop: space(4), backgroundColor: colors.successBg, borderRadius: 999, paddingVertical: space(2), paddingHorizontal: space(4), alignSelf: "center" },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  liveNum: { fontSize: 22, color: colors.success, fontVariant: ["tabular-nums"], letterSpacing: 1 },
  perf: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: space(4), marginHorizontal: -space(5) },
  notch: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bg },
  perfDot: { width: 6, height: 2, borderRadius: 1, backgroundColor: colors.border },
  day: { flex: 1, alignItems: "center", paddingVertical: space(2), borderRadius: radius.md, minHeight: 72 },
  dayOn: { backgroundColor: colors.primary, ...shadow.glow },
  dayToday: { backgroundColor: colors.primarySoft },
  weekDetail: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: space(3),
    paddingTop: space(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: space(1),
    gap: space(2),
  },
  stats: { flexDirection: "row", gap: space(3), marginVertical: space(3) },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(4), ...shadow.sm },
});
