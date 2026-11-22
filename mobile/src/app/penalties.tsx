import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getPolicy, type PolicyBody } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { FONT_FAMILIES, fontOf, tr, useI18n } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Item = PolicyBody["sections"][number]["items"][number];
type Bi = { ar: string; en: string };
type W = "regular" | "medium" | "bold";

// Arabic-friendly matching: ignore diacritics and letter variants.
const norm = (s: string) =>
  s
    .replace(/[ً-ٟـ]/g, "")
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

/**
 * The policy text exists in Arabic and English. Arabic users read Arabic first, everyone else English first;
 * the other version stays underneath as the reference. Policy text always uses fonts that cover Arabic and Latin.
 */
function useViews() {
  const { lang } = useI18n();
  const first: keyof Bi = lang === "ar" ? "ar" : "en";
  const second: keyof Bi = first === "ar" ? "en" : "ar";
  const pol = (w: W = "regular") => ({ fontFamily: FONT_FAMILIES.ar[w] }); // Tajawal: Arabic + Latin
  const sub = (k: keyof Bi) =>
    k === "ar"
      ? { writingDirection: "rtl" as const, textAlign: "right" as const }
      : { writingDirection: "ltr" as const, textAlign: "left" as const };
  return { lang, first, second, pol, sub };
}

export default function Penalties() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(() => getPolicy("penalties"));
  const { lang, first, second, pol, sub } = useViews();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const body = data?.body;
  const nq = norm(q);

  const view = useMemo(() => {
    if (!body) return [];
    return body.sections.map((sec) => ({
      sec,
      items: nq ? sec.items.filter((i) => norm(i.ar).includes(nq) || i.en.toLowerCase().includes(nq)) : sec.items,
    }));
  }, [body, nq]);
  const matches = view.reduce((a, v) => a + v.items.length, 0);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !body ? (
        <Empty icon="document-text-outline" title={tr("pen.empty_title")} hint={tr("pen.empty_hint")} />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt }}>
            <Text weight="bold" style={[{ fontSize: 17 }, pol("bold")]}>
              {first === "ar" ? data?.title : "Disciplinary Penalties Policy"}
            </Text>
            <Text style={[{ marginTop: space(2), lineHeight: 24 }, pol(), sub(first)]}>{body.note[first]}</Text>
            <Text style={[styles.sub, pol(), sub(second)]}>{body.note[second]}</Text>
            <Text style={[styles.sub, { marginTop: space(2) }, pol(), sub(first)]}>{body.basis[first]}</Text>
            {lang === "bn" || lang === "ne" ? (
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
              return (
                <View key={sec.id} style={{ marginBottom: space(3) }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => setOpen((o) => ({ ...o, [sec.id]: !o[sec.id] }))}
                    style={({ pressed }) => [styles.head, pressed && { opacity: 0.85 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text weight="bold" style={[{ color: colors.onPrimary, fontSize: 17 }, pol("bold"), sub(first)]}>
                        {sec[first]}
                      </Text>
                      <Text style={[styles.sub, { color: "rgba(255,255,255,0.8)" }, pol(), sub(second)]}>{sec[second]}</Text>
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
                        <Offence key={it.n} it={it} body={body} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}

          <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center", marginTop: space(2) }}>{tr("pen.source")}</Text>
          {data?.updated_at ? (
            <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center" }}>
              {tr("pen.updated", { date: `${shortDate(data.updated_at.slice(0, 10))} ${data.updated_at.slice(0, 4)}` })}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function Offence({ it, body }: { it: Item; body: PolicyBody }) {
  const { first, second, pol, sub } = useViews();
  const single = it.p.length === 1;
  const plus = it.plus ? body.plus[it.plus] : null;
  return (
    <Card>
      <Row style={{ alignItems: "flex-start", gap: space(3) }}>
        <View style={styles.num}>
          <Text weight="bold" style={{ color: colors.primary, fontSize: 14 }}>
            {it.n}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text weight="medium" style={[{ lineHeight: 26 }, pol("medium"), sub(first)]}>
            {it[first]}
          </Text>
          <Text style={[styles.sub, pol(), sub(second)]}>{it[second]}</Text>
        </View>
      </Row>
      <View style={{ marginTop: space(3), gap: space(2) }}>
        {it.p.map((code, i) => {
          const c = body.codes[code];
          const t = tone(c?.k ?? "pct");
          const step: Bi = single ? { ar: "الجزاء", en: "Penalty" } : body.steps[i];
          return (
            <View key={i} style={styles.pen}>
              <View style={styles.step}>
                <Text weight="bold" style={[{ fontSize: 14 }, pol("bold")]}>
                  {single ? tr("pen.penalty") : step?.[first]}
                </Text>
                <Text style={[styles.sub, { marginTop: 0, fontSize: 12 }, pol(), sub(second)]}>{step?.[second]}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: t.bg }]}>
                <Text weight="bold" style={[{ color: t.fg, fontSize: 14, lineHeight: 22 }, pol("bold"), sub(first)]}>
                  {c?.[first] ?? code}
                </Text>
                <Text style={[styles.sub, { color: t.fg, marginTop: 0, fontSize: 12 }, pol(), sub(second)]}>{c?.[second] ?? ""}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {plus ? (
        <View style={{ marginTop: space(3) }}>
          <Text style={[{ color: colors.muted, fontSize: 13, lineHeight: 20 }, pol(), sub(first)]}>{plus[first]}</Text>
          <Text style={[styles.sub, pol(), sub(second)]}>{plus[second]}</Text>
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
