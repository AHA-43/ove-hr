import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { Card, Empty, ErrorState, IconCircle, Loading, Screen, Section, Text } from "@/components/ui";
import { getAssets, type AssetKind, type MyAsset } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const ICON: Record<AssetKind, IconName> = {
  phone: "phone-portrait",
  laptop: "laptop",
  keys: "key",
  uniform: "shirt",
  card: "card",
  tool: "construct",
  other: "cube",
};
const date = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`;

export default function Assets() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getAssets, []);
  const open = (data || []).filter((a) => !a.returned_on);
  const back = (data || []).filter((a) => a.returned_on);
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="cube-outline" title={tr("asset.empty")} hint={tr("asset.hint")} />
      ) : (
        <>
          <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(3) }}>{tr("asset.hint")}</Text>
          {open.length ? <Section title={tr("asset.with_you", { n: open.length })} /> : null}
          {open.map((a) => (
            <Item key={a.id} a={a} />
          ))}
          {back.length ? <Section title={tr("asset.returned_list")} /> : null}
          {back.map((a) => (
            <Item key={a.id} a={a} />
          ))}
        </>
      )}
    </Screen>
  );
}

function Item({ a }: { a: MyAsset }) {
  const ret = !!a.returned_on;
  return (
    <Card style={{ flexDirection: "row", gap: space(3), opacity: ret ? 0.75 : 1 }}>
      <IconCircle name={ICON[a.kind] ?? "cube"} color={ret ? colors.muted : colors.primary} bg={ret ? colors.surfaceAlt : colors.primarySoft} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space(2) }}>
          <Text weight="bold" style={{ flexShrink: 1 }}>
            {a.name}
          </Text>
          <View style={[styles.pill, { backgroundColor: ret ? colors.successBg : colors.warningBg }]}>
            <Text weight="bold" style={{ fontSize: 12, color: ret ? colors.success : colors.warning }}>
              {tr(ret ? "asset.returned" : "asset.held")}
            </Text>
          </View>
        </View>
        {a.serial ? <Text style={{ color: colors.muted, fontSize: 13 }}>{a.serial}</Text> : null}
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>
          {tr("asset.given", { d: date(a.given_on) })}
          {a.returned_on ? "  ·  " + tr("asset.back_on", { d: date(a.returned_on) }) : ""}
        </Text>
        {a.note ? <Text style={{ fontSize: 13, marginTop: 2 }}>{a.note}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ pill: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" } });
