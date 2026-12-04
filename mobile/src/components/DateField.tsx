import { m } from "@/lib/motion";
import { Ionicons } from "@/components/Icon";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ui";
import { addMonths, dayShortNames, iso, longDate, monthDays, monthTitle, parse } from "@/lib/dates";
import { tr, useI18n } from "@/lib/i18n";
import { colors, radius, space, TOUCH } from "@/lib/theme";

/** A tappable field that opens a month calendar. Values are 'YYYY-MM-DD'. */
export function DateField({
  label,
  value,
  onChange,
  min,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  min?: string;
}) {
  const { rtl } = useI18n();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 8) + "01");
  const days = monthDays(month);
  const lead = parse(days[0]).getDay(); // empty cells before the 1st (week starts Sunday)
  const cells: (string | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const today = iso(new Date());

  return (
    <View style={{ marginBottom: space(4) }}>
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${longDate(value)}`}
        onPress={() => {
          setMonth(value.slice(0, 8) + "01");
          setOpen(true);
        }}
        style={styles.field}
      >
        <Text>{longDate(value)}</Text>
        <Ionicons name="calendar-outline" size={22} color={colors.primary} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable {...(m("dlg") as object)} style={styles.sheet} onPress={() => {}}>
            <View style={styles.header}>
              <Pressable accessibilityLabel={tr("att.prev")} style={styles.nav} onPress={() => setMonth(addMonths(month, -1))}>
                <Ionicons name={rtl ? "chevron-forward" : "chevron-back"} size={24} color={colors.primary} />
              </Pressable>
              <Text weight="bold" style={{ fontSize: 18 }}>
                {monthTitle(month)}
              </Text>
              <Pressable accessibilityLabel={tr("att.next")} style={styles.nav} onPress={() => setMonth(addMonths(month, 1))}>
                <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={24} color={colors.primary} />
              </Pressable>
            </View>
            <View style={styles.grid}>
              {dayShortNames().map((d) => (
                <View key={d} style={styles.cell}>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{d}</Text>
                </View>
              ))}
              {cells.map((d, i) => {
                if (!d) return <View key={"e" + i} style={styles.cell} />;
                const disabled = !!min && d < min;
                const selected = d === value;
                return (
                  <Pressable
                    key={d}
                    disabled={disabled}
                    accessibilityLabel={longDate(d)}
                    accessibilityState={{ selected, disabled }}
                    onPress={() => {
                      onChange(d);
                      setOpen(false);
                    }}
                    style={[styles.cell, styles.day, selected && styles.daySel, d === today && !selected && styles.dayToday]}
                  >
                    <Text
                      weight={selected ? "bold" : "regular"}
                      style={{ color: selected ? colors.onPrimary : disabled ? colors.border : colors.text }}
                    >
                      {+d.slice(8)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backdrop: { flex: 1, backgroundColor: "rgba(42,30,22,0.4)", justifyContent: "center", padding: space(5) },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(4) },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space(3) },
  nav: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: "center", justifyContent: "center" },
  day: { borderRadius: 22 },
  daySel: { backgroundColor: colors.primary },
  dayToday: { borderWidth: 1, borderColor: colors.accent },
});
