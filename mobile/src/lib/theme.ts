// OVE brand: deep forest green, olive, warm cream. Soft shadows instead of hard borders.
export const colors: Record<string, string> & {
  bg: string; surface: string; surfaceAlt: string; border: string; text: string; muted: string; primary: string; primaryDark: string;
  primarySoft: string; onPrimary: string; accent: string; olive: string; sand: string; gold: string; success: string; successBg: string;
  warning: string; warningBg: string; danger: string; dangerBg: string; info: string; infoBg: string;
} = {
  bg: "#F4F1E8",
  surface: "#FFFFFF",
  surfaceAlt: "#EEEBDF",
  border: "#E4E0D2",
  text: "#18231A",
  muted: "#687262",
  primary: "#2B4A2B",
  primaryDark: "#16291A",
  primarySoft: "#E5ECDD",
  onPrimary: "#FFFFFF",
  accent: "#7E8B63",
  olive: "#A9B78A",
  sand: "#F6EBCB",
  gold: "#B9862C",
  success: "#2F7A52",
  successBg: "#E1F1E7",
  warning: "#8A5A12",
  warningBg: "#F8EBD3",
  danger: "#B3402F",
  dangerBg: "#F8E2DD",
  info: "#3A5A6E",
  infoBg: "#E2EBEF",
};

export const gradients = {
  hero: ["#0F1F12", "#20391F", "#3B5A33"] as const as readonly [string, string, string],
  primary: ["#335833", "#1E3A20"] as const as readonly [string, string],
  sand: ["#FBF3DC", "#F2E4BC"] as const as readonly [string, string],
};

// ---------- Night mode ----------
// Chosen once at start-up (before any StyleSheet is built): "light" | "dark" | "auto" (follows the phone).
// Changing it reloads the app so every screen picks up the new palette.
export type ThemePref = "light" | "dark" | "auto";
const DARK: Partial<typeof colors> = {
  bg: "#0E1A11",
  surface: "#16251A",
  surfaceAlt: "#1D3022",
  border: "#263A2B",
  text: "#EEF1E6",
  muted: "#9CA895",
  primary: "#B7C597",
  primaryDark: "#16291A",
  primarySoft: "#223628",
  onPrimary: "#10200F",
  accent: "#A9B78A",
  olive: "#A9B78A",
  sand: "#2E2A1B",
  gold: "#DDAE55",
  success: "#77C99A",
  successBg: "#17321F",
  warning: "#E8B96C",
  warningBg: "#352A18",
  danger: "#F0907E",
  dangerBg: "#3B201B",
  info: "#93B6CA",
  infoBg: "#1A2B33",
};
export function themePref(): ThemePref {
  try {
    const v = globalThis.localStorage?.getItem("ove.theme");
    return v === "dark" || v === "auto" ? v : "light";
  } catch {
    return "light";
  }
}
export const isDark = (() => {
  const p = themePref();
  if (p === "dark") return true;
  if (p === "auto") return !!globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return false;
})();
if (isDark) {
  Object.assign(colors, DARK);
  gradients.primary = ["#C2CFA2", "#94A574"];
  gradients.sand = ["#2E2A1B", "#262316"];
  gradients.hero = ["#070F09", "#122216", "#22391F"];
}
/** Switching theme repaints every screen, so the app reloads. To make that feel smooth, the screen first fades into the new
 *  background colour, and the page that loads next starts from that same colour (no splash) and fades the app in. */
export function setThemePref(p: ThemePref) {
  const dark = p === "dark" || (p === "auto" && !!globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches);
  const target = dark ? (DARK.bg as string) : "#F4F1E8";
  const finish = () => {
    try {
      globalThis.localStorage?.setItem("ove.theme", p);
      globalThis.sessionStorage?.setItem("ove.fade", target);
    } catch {
      /* private mode */
    }
    globalThis.location?.reload();
  };
  const doc = globalThis.document;
  if (!doc?.body) return finish();
  const ov = doc.createElement("div");
  ov.style.cssText = `position:fixed;inset:0;z-index:99999;background:${target};opacity:0;transition:opacity .32s ease;pointer-events:all`;
  doc.body.appendChild(ov);
  void ov.offsetHeight; // start the transition from opacity 0
  ov.style.opacity = "1";
  setTimeout(finish, 340);
}

export const radius = { sm: 12, md: 16, lg: 22, xl: 30 };
export const space = (n: number) => n * 4;
export const TOUCH = 52;

// Layered, warm-tinted shadows (works on web and on the new architecture).
export const shadow = {
  sm: { boxShadow: "0 1px 2px rgba(22,41,26,0.05), 0 2px 8px rgba(22,41,26,0.05)" },
  md: { boxShadow: "0 2px 4px rgba(22,41,26,0.04), 0 8px 24px rgba(22,41,26,0.08)" },
  lg: { boxShadow: "0 4px 10px rgba(22,41,26,0.06), 0 18px 44px rgba(22,41,26,0.16)" },
  glow: { boxShadow: "0 6px 18px rgba(43,74,43,0.35)" },
} as const;

/** Bottom space so content clears the floating tab bar. */
export const TABBAR_SPACE = 112;
