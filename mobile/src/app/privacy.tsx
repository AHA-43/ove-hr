import { View } from "react-native";
import { Card, Screen, Text } from "@/components/ui";
import { PRIVACY_SECTIONS, PRIVACY_UPDATED } from "@/lib/privacy";
import { colors, space } from "@/lib/theme";

export default function Privacy() {
  return (
    <Screen>
      <Text style={{ color: colors.muted, marginBottom: space(4) }}>آخر تحديث: {PRIVACY_UPDATED}</Text>
      {PRIVACY_SECTIONS.map((s) => (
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
