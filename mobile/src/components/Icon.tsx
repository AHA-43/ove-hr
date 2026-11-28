import { Ionicons as Generic } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { OveIcon, oveFor } from "@/components/OveIcon";
import { accentFor } from "@/components/ui";

/** Drop-in for Ionicons: icons that exist in the OVE set are drawn with it (same strokes everywhere), the rest fall back to Ionicons. */
export function Ionicons({ name, size = 24, color = "#000", ...rest }: ComponentProps<typeof Generic>) {
  const o = oveFor(name as string);
  if (o) return <OveIcon name={o} size={size as number} color={color as string} accent={accentFor(color as string)} />;
  return <Generic name={name} size={size} color={color} {...rest} />;
}
