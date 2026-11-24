import { getLang } from "./i18n";

/** Branch names are stored in Arabic. In the English app they read as the shop's own English names. */
const EN: Record<string, string> = {
  "فرع الروضة": "Rawdah Branch",
  "فرع السلام": "Al Salam Branch",
  "فرع الملك": "King Abdullah Road Branch",
};
export const branchName = (b: string | null | undefined) => (b ? (getLang() === "en" ? (EN[b.trim()] ?? b) : b) : "");
