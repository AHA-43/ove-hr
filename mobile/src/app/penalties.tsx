import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getPolicy, type PolicyBody } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { colors, fonts, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Item = PolicyBody["sections"][number]["items"][number];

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

export default function Penalties() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(() => getPolicy("penalties"));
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
        <Empty icon="document-text-outline" title="لم تُنشر اللائحة بعد" hint="تواصل مع الموارد البشرية." />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt }}>
            <Text weight="bold" style={{ fontSize: 17 }}>
              {data?.title}
            </Text>
            <Text style={{ marginTop: space(2), lineHeight: 24 }}>{body.note.ar}</Text>
            <Text style={styles.en}>{body.note.en}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: space(2) }}>{body.basis.ar}</Text>
            <Text style={[styles.en, { marginTop: 0 }]}>{body.basis.en}</Text>
          </Card>

          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="ابحث في المخالفات (مثال: تأخر، غياب، جوال)"
            placeholderTextColor={colors.muted}
            style={styles.search}
            accessibilityLabel="بحث في المخالفات"
            returnKeyType="search"
          />

          {nq && !matches ? (
            <Empty icon="search-outline" title="لا توجد نتائج" hint="جرّب كلمة أخرى." />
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
                      <Text weight="bold" style={{ color: colors.onPrimary, fontSize: 17 }}>
                        {sec.ar}
                      </Text>
                      <Text style={[styles.en, { color: "rgba(255,255,255,0.8)" }]}>{sec.en}</Text>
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

          <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center", marginTop: space(2) }}>
            ملحق دليل الموظف · مقهى أوفي
          </Text>
          {data?.updated_at ? (
            <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center" }}>
              آخر تحديث: {shortDate(data.updated_at.slice(0, 10))} {data.updated_at.slice(0, 4)}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function Offence({ it, body }: { it: Item; body: PolicyBody }) {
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
          <Text weight="medium" style={{ lineHeight: 26 }}>
            {it.ar}
          </Text>
          <Text style={styles.en}>{it.en}</Text>
        </View>
      </Row>
      <View style={{ marginTop: space(3), gap: space(2) }}>
        {it.p.map((code, i) => {
          const c = body.codes[code];
          const t = tone(c?.k ?? "pct");
          const step = single ? { ar: "الجزاء", en: "Penalty" } : body.steps[i];
          return (
            <View key={i} style={styles.pen}>
              <View style={styles.step}>
                <Text weight="bold" style={{ fontSize: 14 }}>
                  {step?.ar}
                </Text>
                <Text style={[styles.en, { marginTop: 0, fontSize: 12 }]}>{step?.en}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: t.bg }]}>
                <Text weight="bold" style={{ color: t.fg, fontSize: 14, lineHeight: 22 }}>
                  {c?.ar ?? code}
                </Text>
                <Text style={[styles.en, { color: t.fg, marginTop: 0, fontSize: 12 }]}>{c?.en ?? ""}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {plus ? (
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: space(3), lineHeight: 20 }}>
          {plus.ar}
          {"\n"}
          <Text style={[styles.en, { marginTop: 0 }]}>{plus.en}</Text>
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  // English lines are always left-to-right, even inside the right-to-left layout.
  en: { color: colors.muted, fontSize: 13, marginTop: 4, writingDirection: "ltr", textAlign: "left", lineHeight: 19 },
  search: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    fontFamily: fonts.regular,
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
  step: { width: 78, justifyContent: "center" },
  pill: { flex: 1, borderRadius: radius.sm, paddingHorizontal: space(3), paddingVertical: space(2), justifyContent: "center" },
});
