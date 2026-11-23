// OVE icon set, drawn from the brand identity:
//  · thin, even, rounded strokes like the light geometric "ove" wordmark
//  · the secondary mark — three round windows (●●●) — reappears as the accent in many icons
//  · the wordmark's olive underline bar is the accent on others
// Each icon is a 24×24 line drawing in `color`; the accent (dots / bar) is filled in `accent`.
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";

export type OveIconName =
  | "home"
  | "schedule"
  | "requests"
  | "bell"
  | "profile"
  | "leave"
  | "advance"
  | "swap"
  | "attendance"
  | "payslip"
  | "documents"
  | "custody"
  | "announce"
  | "branches"
  | "shield"
  | "permission"
  | "letter"
  | "upload"
  | "cup";

type P = { c: string; a: string };
// Zarid-Slab-like line: thin, square ends, mitred corners.
const S = { strokeWidth: 1.5, strokeLinecap: "square" as const, strokeLinejoin: "miter" as const, fill: "none" };
/** The wordmark underline: every icon stands on it. */
const base = (a: string, x = 3, w = 18) => <Rect x={x} y={20.4} width={w} height={2.4} fill={a} />;
/** A small "o" (open circle, like the wordmark letter). */
const o = (cx: number, cy: number, r: number, c: string) => <Circle cx={cx} cy={cy} r={r} stroke={c} strokeWidth={1.5} fill="none" />;
/** Slab serif: a short flat foot centred on x. */
const serif = (x: number, y: number, c: string, w = 3) => <Path d={`M${x - w / 2} ${y}h${w}`} stroke={c} strokeWidth={1.5} strokeLinecap="butt" />;

const ICONS: Record<OveIconName, (p: P) => React.ReactNode> = {
  // House with the round "o" window, standing on the bar.
  home: ({ c, a }) => (
    <>
      <Path d="M4.5 17.5V9.5L12 3.5l7.5 6v8" stroke={c} {...S} />
      {serif(4.5, 17.5, c)}
      {serif(19.5, 17.5, c)}
      {o(12, 11.5, 2.6, c)}
      {base(a)}
    </>
  ),
  // A calendar whose row of days is the three windows: o o o.
  schedule: ({ c, a }) => (
    <>
      <Path d="M4 5h16v12.5H4z" stroke={c} {...S} />
      <Path d="M8 2.5V5M16 2.5V5" stroke={c} {...S} />
      {serif(8, 2.5, c, 2.6)}
      {serif(16, 2.5, c, 2.6)}
      {o(7.4, 11.5, 1.45, c)}
      {o(12, 11.5, 1.45, c)}
      {o(16.6, 11.5, 1.45, c)}
      {base(a)}
    </>
  ),
  // A sheet carrying the wordmark's "e".
  requests: ({ c, a }) => (
    <>
      <Path d="M5.5 2.5h9l4 4v11h-13z" stroke={c} {...S} />
      <Path d="M14.5 2.5v4h4" stroke={c} {...S} />
      <Path d="M9.3 11.6h5.2a2.6 2.6 0 1 0-.8 1.9" stroke={c} strokeWidth={1.5} fill="none" strokeLinecap="butt" />
      {base(a)}
    </>
  ),
  // Bell with a slab foot; the clapper is a small "o".
  bell: ({ c, a }) => (
    <>
      <Path d="M7 14.5V9.5a5 5 0 0 1 10 0v5" stroke={c} {...S} />
      <Path d="M4.5 14.5h15" stroke={c} strokeWidth={1.5} strokeLinecap="butt" />
      {serif(12, 2.8, c, 2.4)}
      <Path d="M12 2.8v1.7" stroke={c} strokeWidth={1.5} />
      {o(12, 17.4, 1.3, c)}
      {base(a)}
    </>
  ),
  // The letters themselves: "o" (head) over "v" (shoulders).
  profile: ({ c, a }) => (
    <>
      {o(12, 6.5, 3.6, c)}
      <Path d="M5.5 11.5 12 17.8l6.5-6.3" stroke={c} {...S} />
      {serif(5.5, 11.5, c, 3.4)}
      {serif(18.5, 11.5, c, 3.4)}
      {base(a)}
    </>
  ),
  // Beach umbrella planted in the bar.
  leave: ({ c, a }) => (
    <>
      <Path d="M3.5 11a8.5 8.5 0 0 1 17 0z" stroke={c} {...S} />
      <Path d="M9 11a3 7.5 0 0 1 6 0" stroke={c} strokeWidth={1.2} fill="none" />
      <Path d="M12 11v9" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  // Banknote with an "o" seal and slab-cut corners.
  advance: ({ c, a }) => (
    <>
      <Path d="M3 6h18v11H3z" stroke={c} {...S} />
      {o(12, 11.5, 2.6, c)}
      <Path d="M5.5 8.5h2M16.5 14.5h2" stroke={c} strokeWidth={1.5} strokeLinecap="butt" />
      {base(a)}
    </>
  ),
  // Two slab arrows passing each other.
  swap: ({ c, a }) => (
    <>
      <Path d="M4 7h14.5M15 3.5 18.5 7 15 10.5" stroke={c} {...S} />
      <Path d="M20 14H5.5M9 10.5 5.5 14 9 17.5" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  // Fingerprint drawn as nested "o" arcs.
  attendance: ({ c, a }) => (
    <>
      <Path d="M5.5 15.5V11a6.5 6.5 0 0 1 13 0v4.5" stroke={c} {...S} />
      <Path d="M8.6 17.5V11a3.4 3.4 0 0 1 6.8 0v6.5" stroke={c} {...S} />
      <Path d="M12 10.5v7" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  // Receipt with a torn edge and the "e" total line.
  payslip: ({ c, a }) => (
    <>
      <Path d="M5.5 2.5h13v15l-2.2-1.4-2.1 1.4-2.2-1.4-2.2 1.4-2.1-1.4-2.2 1.4z" stroke={c} {...S} />
      <Path d="M8.5 6.5h7M8.5 9.5h7" stroke={c} strokeWidth={1.5} strokeLinecap="butt" />
      <Path d="M8.5 12.5h3.5" stroke={c} strokeWidth={2.4} strokeLinecap="butt" />
      {base(a)}
    </>
  ),
  // Folder with three windows on its tab.
  documents: ({ c, a }) => (
    <>
      <Path d="M3.5 5h6l2 2.5h9v10h-17z" stroke={c} {...S} />
      {o(7.8, 12.5, 1.25, c)}
      {o(12, 12.5, 1.25, c)}
      {o(16.2, 12.5, 1.25, c)}
      {base(a)}
    </>
  ),
  // Box resting on the bar.
  custody: ({ c, a }) => (
    <>
      <Path d="M4 7.5 12 3.5l8 4v10H4z" stroke={c} {...S} />
      <Path d="M4 7.5h16M10 7.5v4h4v-4" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  // Megaphone whose sound is o o o.
  announce: ({ c, a }) => (
    <>
      <Path d="M3.5 9h3.5l7-4.5v13L7 13H3.5z" stroke={c} {...S} />
      <Path d="M6.5 13v4.5" stroke={c} {...S} />
      {serif(6.5, 17.5, c, 2.6)}
      {o(18, 6.5, 1.2, c)}
      {o(19.5, 11, 1.2, c)}
      {o(18, 15.5, 1.2, c)}
      {base(a)}
    </>
  ),
  // Café front: awning, three windows, door.
  branches: ({ c, a }) => (
    <>
      <Path d="M3 8.5 4.5 3.5h15L21 8.5z" stroke={c} {...S} />
      <Path d="M4.5 8.5v9h15v-9" stroke={c} {...S} />
      {o(7.7, 12.5, 1.2, c)}
      {o(12, 12.5, 1.2, c)}
      {o(16.3, 12.5, 1.2, c)}
      {base(a)}
    </>
  ),
  shield: ({ c, a }) => (
    <>
      <Path d="M12 2.5 19 5v5.5c0 3.6-2.6 6.3-7 7.5-4.4-1.2-7-3.9-7-7.5V5z" stroke={c} {...S} />
      <Path d="M9 10.2l2.2 2.2L15.5 8" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  // Clock = a big "o" with slab hands.
  permission: ({ c, a }) => (
    <>
      {o(12, 10, 7.5, c)}
      <Path d="M12 5.5V10h3.5" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  letter: ({ c, a }) => (
    <>
      <Path d="M3 4.5h18v13H3z" stroke={c} {...S} />
      <Path d="m3 4.5 9 7 9-7" stroke={c} {...S} />
      {base(a)}
    </>
  ),
  upload: ({ c, a }) => (
    <>
      <Path d="M12 16.5V4M7.5 8.5 12 4l4.5 4.5" stroke={c} {...S} />
      {serif(12, 16.5, c, 4)}
      {base(a)}
    </>
  ),
  // The OVE cup: steam is the three windows.
  cup: ({ c, a }) => (
    <>
      <Path d="M4.5 9.5h12v3.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z" stroke={c} {...S} />
      <Path d="M16.5 11h1.5a2.3 2.3 0 0 1 0 4.6h-1.8" stroke={c} {...S} />
      {o(7.5, 5, 1.2, c)}
      {o(10.5, 4, 1.2, c)}
      {o(13.5, 5, 1.2, c)}
      {base(a)}
    </>
  ),
};

export function OveIcon({ name, size = 24, color = colors.primary, accent = colors.olive }: { name: OveIconName; size?: number; color?: string; accent?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {ICONS[name]({ c: color, a: accent })}
    </Svg>
  );
}

/** Generic (Ionicons) names used across the app → their OVE counterpart. */
const FROM_ION: Record<string, OveIconName> = {
  home: "home", calendar: "schedule", "document-text": "requests", notifications: "bell", person: "profile",
  airplane: "leave", cash: "advance", "swap-horizontal": "swap", "finger-print": "attendance", wallet: "payslip",
  "folder-open": "documents", folder: "documents", cube: "custody", megaphone: "announce", business: "branches",
  "shield-checkmark": "shield", time: "permission", mail: "letter", "mail-open": "letter", "cloud-upload": "upload",
  cafe: "cup",
};
export function oveFor(ion: string): OveIconName | null {
  return FROM_ION[ion.replace(/-outline$|-sharp$/, "")] ?? null;
}
