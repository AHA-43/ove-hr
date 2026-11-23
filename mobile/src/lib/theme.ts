// OVE brand: deep forest green, olive, warm cream. Soft shadows instead of hard borders.
export const colors = {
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
  hero: ["#0F1F12", "#20391F", "#3B5A33"] as const,
  primary: ["#335833", "#1E3A20"] as const,
  sand: ["#FBF3DC", "#F2E4BC"] as const,
};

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
