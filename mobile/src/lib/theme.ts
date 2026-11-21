// OVE brand palette (from the identity guide): deep green, olive, sage, cream. Light mode only.
export const colors = {
  bg: "#F5F2EA",
  surface: "#FFFFFF",
  surfaceAlt: "#E8E6D8",
  border: "#D5D3C2",
  text: "#1E2A1C",
  muted: "#5F6B58",
  primary: "#2B4A2B",
  primaryDark: "#1C3320",
  onPrimary: "#FFFFFF",
  accent: "#7C8C62",
  success: "#2F7A52",
  successBg: "#E3F1E8",
  warning: "#8A5A12",
  warningBg: "#F8EBD3",
  danger: "#B3402F",
  dangerBg: "#F7E1DC",
  info: "#3A5A6E",
  infoBg: "#E3EBEE",
};

export const fonts = {
  regular: "Tajawal_400Regular",
  medium: "Tajawal_500Medium",
  bold: "Tajawal_700Bold",
};

export const radius = { sm: 10, md: 14, lg: 20 };
export const space = (n: number) => n * 4;

/** Minimum comfortable touch target. */
export const TOUCH = 52;
