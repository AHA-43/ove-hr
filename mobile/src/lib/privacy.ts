// Single source for the privacy policy: privacy.json feeds both this app and docs/privacy-policy.html.
import data from "./privacy.json";
import type { Lang } from "./i18n";

export const PRIVACY_UPDATED = data.updated; // ISO date
export const PRIVACY_CONTACT = data.contact;

/** Sections for a language, with the contact email filled in. */
export function privacySections(lang: Lang): { title: string; body: string }[] {
  return data.langs[lang].sections.map((s) => ({ title: s.title, body: s.body.split("{email}").join(PRIVACY_CONTACT) }));
}
