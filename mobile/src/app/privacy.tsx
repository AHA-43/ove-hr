import { View } from "react-native";
import { Card, Screen, Text } from "@/components/ui";
import { shortDate } from "@/lib/dates";
import { tr, useI18n } from "@/lib/i18n";
import { PRIVACY_UPDATED, privacySections } from "@/lib/privacy";
import { colors, space } from "@/lib/theme";

export default function Privacy() {
  const { lang } = useI18n();
  return (
    <Screen>
      <Text style={{ color: colors.muted, marginBottom: space(4) }}>
        {tr("priv.updated", { date: `${shortDate(PRIVACY_UPDATED)} ${PRIVACY_UPDATED.slice(0, 4)}` })}
      </Text>
      {privacySections(lang).map((s) => (
        <Card key={s.title}>
          <Text weight="bold" style={{ fontSize: 18, marginBottom: space(2) }}>
            {s.title}
          </Text>
          <Text style={{ lineHeight: 26 }}>{s.body}</Text>
        </Card>
      ))}
      <View style={{ height: space(4) }} />
    </Screen>
  );
}
