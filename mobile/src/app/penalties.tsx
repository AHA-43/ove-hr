import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextStyle } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getPolicy, getPolicyTx, type PolicyBody, type PolicyTx } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { FONT_FAMILIES, fontOf, tr, useI18n, type Lang } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Item = PolicyBody["sections"][number]["items"][number];
type Bi = { ar: string; en: string };
type W = "regular" | "medium" | "bold";
/** A policy text in Arabic + English, plus the Bengali/Nepali wording `t` when it has been published. */
type Txt = Bi & { t?: string };

// Arabic-friendly matching: ignore diacritics and letter variants.
const norm = (s: string) =>
  s
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .trim();

function tone(k: string) {
  if (k === "warn") return { fg: colors.info, bg: colors.infoBg };
  if (k === "pct") return { fg: colors.primary, bg: colors.surfaceAlt };
  if (k === "days") return { fg: colors.warning, bg: colors.warningBg };
  return { fg: colors.danger, bg: colors.dangerBg };
}

/** The same policy with the translation attached to every text (when there is one). */
type Merged = {
  note: Txt;
  basis: Txt;
  steps: Txt[];
  codes: Record<string, Txt & { k: string }>;
  plus: Record<string, Txt>;
  sections: { id: string; title: Txt; items: (Item & { tt?: string })[] }[];
};

function merge(body: PolicyBody, tx: PolicyTx | null): Merged {
  return {
    note: { ...body.note, t: tx?.note },
    basis: { ...body.basis, t: tx?.basis },
    steps: body.steps.map((x, i) => ({ ...x, t: tx?.steps[i] })),
    codes: Object.fromEntries(Object.entries(body.codes).map(([k, v]) => [k, { ...v, t: tx?.codes[k] }])),
    plus: Object.fromEntries(Object.entries(body.plus).map(([k, v]) => [k, { ...v, t: tx?.plus[k] }])),
    sections: body.sections.map((sec, si) => ({
      id: sec.id,
      title: { ar: sec.ar, en: sec.en, t: tx?.sections[si]?.t },
      items: sec.items.map((it) => ({ ...it, tt: tx?.sections[si]?.items.find((x) => x.n === it.n)?.t })),
    })),
  };
}

/**
 * Arabic users read Arabic first with English under it. Bengali/Nepali users read their own language first with English
 * under it. Everyone else reads English first with Arabic under it. Policy text in Arabic/English always uses fonts
 * that cover Arabic and Latin; the translated wording uses the app font for its script.
 */
function useView() {
  const { lang } = useI18n();
  const rtlLang = lang === "ar";
  const own = (w: W): TextStyle => ({ fontFamily: fontOf(w), writingDirection: rtlLang ? "rtl" : "ltr" });
  const lat = (w: W = "regular"): TextStyle => ({ fontFamily: FONT_FAMILIES.ar[w] });
  const dir = (rtl: boolean): TextStyle => (rtl ? { writingDirection: "rtl", textAlign: "right" } : { writingDirection: "ltr", textAlign: "left" });
  /** [primary text, primary style, secondary text, secondary style] */
  function pair(o: Txt, w: W = "regular") {
    if (lang === "ar") return { a: o.ar, as: [lat(w), dir(true)], b: o.en, bs: [lat(), dir(false)] };
    if ((lang === "bn" || lang === "ne") && o.t) return { a: o.t, as: [own(w)], b: o.en, bs: [lat(), dir(false)] };
    return { a: o.en, as: [lat(w), dir(false)], b: o.ar, bs: [lat(), dir(true)] };
  }
  return { lang: lang as Lang, pair };
}

export default function Penalties() {
  const { lang } = useI18n();
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [policy, tx] = await Promise.all([getPolicy("penalties"), lang === "bn" || lang === "ne" ? getPolicyTx(lang) : Promise.resolve(null)]);
    return policy ? { title: policy.title, updated_at: policy.updated_at, hasTx: !!tx, m: merge(policy.body, tx) } : null;
  }, [lang]);
  const { pair } = useView();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const nq = norm(q);
  const m = data?.m;

  const view = useMemo(() => {
    if (!m) return [];
    return m.sections.map((sec) => ({
      sec,
      items: nq
        ? sec.items.filter((i) => norm(i.ar).includes(nq) || i.en.toLowerCase().includes(nq) || (i.tt ?? "").toLowerCase().includes(nq))
        : sec.items,
    }));
  }, [m, nq]);
  const matches = view.reduce((a, v) => a + v.items.length, 0);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data || !m ? (
        <Empty icon="document-text-outline" title={tr("pen.empty_title")} hint={tr("pen.empty_hint")} />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt }}>
            <Text weight="bold" style={{ fontSize: 17 }}>
              {tr("nav.penalties")}
            </Text>
            <NoteLines t={m.note} style={{ marginTop: space(2), lineHeight: 24 }} />
            <NoteLines t={m.basis} small style={{ marginTop: space(2) }} />
            {(lang === "bn" || lang === "ne") && !data.hasTx ? (
              <Text style={{ color: colors.warning, fontSize: 13, marginTop: space(2) }}>{tr("pen.note_langs")}</Text>
            ) : null}
          </Card>

          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={tr("pen.search_ph")}
            placeholderTextColor={colors.muted}
            style={[styles.search, { fontFamily: fontOf("regular") }]}
            accessibilityLabel={tr("pen.search_label")}
            returnKeyType="search"
          />

          {nq && !matches ? (
            <Empty icon="search-outline" title={tr("pen.none_title")} hint={tr("pen.none_hint")} />
          ) : (
            view.map(({ sec, items }) => {
              if (nq && !items.length) return null;
              const expanded = nq ? true : !!open[sec.id];
              const h = pair(sec.title, "bold");
              return (
                <View key={sec.id} style={{ marginBottom: space(3) }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))}
                    style={({ pressed }) => [styles.head, pressed && { opacity: 0.85 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text weight="bold" style={[{ color: colors.onPrimary, fontSize: 17 }, ...h.as]}>
                        {h.a}
                      </Text>
                      <Text style={[styles.sub, { color: "rgba(255,255,255,0.8)" }, ...h.bs]}>{h.b}</Text>
                    </View>
                    <View style={styles.count}>
                      <Text weight="bold" style={{ color: colors.primary, fontSize: 14 }}>
                        {items.length}
                      </Text>
                    </View>
                    <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={22} color={colors.onPrimary} />
                  </Pressable>
                  {expanded ? (
                    <View style={{ marginTop: space(2) }}>
                      {items.map((it) => (
                        <Offence key={it.n} it={it} m={m} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}

          <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center", marginTop: space(2) }}>{tr("pen.source")}</Text>
          {data.updated_at ? (
            <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center" }}>
              {tr("pen.updated", { date: `${shortDate(data.updated_at.slice(0, 10))} ${data.updated_at.slice(0, 4)}` })}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function NoteLines({ t, style, small }: { t: Txt; style?: TextStyle; small?: boolean }) {
  const { pair } = useView();
  const x = pair(t);
  return (
    <>
      <Text style={[small ? { color: colors.muted, fontSize: 13 } : null, style, ...x.as]}>{x.a}</Text>
      <Text style={[styles.sub, ...x.bs]}>{x.b}</Text>
    </>
  );
}

function Offence({ it, m }: { it: Item & { tt?: string }; m: Merged }) {
  const { pair } = useView();
  const single = it.p.length === 1;
  const plus = it.plus ? m.plus[it.plus] : null;
  const body = pair({ ar: it.ar, en: it.en, t: it.tt }, "medium");
  const pl = plus ? pair(plus) : null;
  return (
    <Card>
      <Row style={{ alignItems: "flex-start", gap: space(3) }}>
        <View style={styles.num}>
          <Text weight="bold" style={{ color: colors.primary, fontSize: 14 }}>
            {it.n}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text weight="medium" style={[{ lineHeight: 26 }, ...body.as]}>
            {body.a}
          </Text>
          <Text style={[styles.sub, ...body.bs]}>{body.b}</Text>
        </View>
      </Row>
      <View style={{ marginTop: space(3), gap: space(2) }}>
        {it.p.map((code, i) => {
          const c = m.codes[code];
          const t = tone(c?.k ?? "pct");
          const step = single ? null : pair(m.steps[i], "bold");
          const pen = c ? pair(c, "bold") : null;
          return (
            <View key={i} style={styles.pen}>
              <View style={styles.step}>
                <Text weight="bold" style={[{ fontSize: 14 }, ...(step?.as ?? [])]}>
                  {single ? tr("pen.penalty") : step?.a}
                </Text>
                <Text style={[styles.sub, { marginTop: 0, fontSize: 12 }, ...(step?.bs ?? [])]}>{single ? "" : step?.b}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: t.bg }]}>
                <Text weight="bold" style={[{ color: t.fg, fontSize: 14, lineHeight: 22 }, ...(pen?.as ?? [])]}>
                  {pen?.a ?? code}
                </Text>
                <Text style={[styles.sub, { color: t.fg, marginTop: 0, fontSize: 12 }, ...(pen?.bs ?? [])]}>{pen?.b ?? ""}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {pl ? (
        <View style={{ marginTop: space(3) }}>
          <Text style={[{ color: colors.muted, fontSize: 13, lineHeight: 20 }, ...pl.as]}>{pl.a}</Text>
          <Text style={[styles.sub, ...pl.bs]}>{pl.b}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  sub: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 19 },
  search: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    fontSize: 16,
    color: colors.text,
    marginBottom: space(4),
  },
  head: {
    minHeight: 64,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
  },
  count: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  num: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  pen: { flexDirection: "row", alignItems: "stretch", gap: space(2) },
  step: { width: 82, justifyContent: "center" },
  pill: { flex: 1, borderRadius: radius.sm, paddingHorizontal: space(3), paddingVertical: space(2), justifyContent: "center" },
});
