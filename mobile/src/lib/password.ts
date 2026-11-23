// Password rules shown live while the employee picks a password (sign-up and reset).
// The server additionally refuses passwords found in leaked-password lists; these rules
// keep people away from the usual culprits (short, digits only, 12345678, aaaaaaaa...).
export type PwRule = "len" | "letter" | "digit" | "simple";

const SEQ = "0123456789abcdefghijklmnopqrstuvwxyz";
const COMMON = ["password", "qwerty", "asdf", "zxcv", "iloveyou", "admin", "welcome", "letmein", "ove", "123123", "112233", "102030", "000000", "111111"];

/** True when the password is mostly a run (1234, 4321, abcd), a repeated chunk, or a well-known word. */
function tooSimple(pw: string) {
  const s = pw.toLowerCase();
  if (!s) return true;
  if (/^(.)\1+$/.test(s)) return true; // aaaaaaaa
  if (/^(.{1,4})\1+$/.test(s)) return true; // abab..., 123123...
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    const a = SEQ.indexOf(s[i - 1]!);
    const b = SEQ.indexOf(s[i]!);
    if (a >= 0 && b >= 0 && Math.abs(b - a) === 1 && (i < 2 || SEQ.indexOf(s[i - 1]!) - SEQ.indexOf(s[i - 2]!) === b - a)) {
      run++;
      if (run >= 5) return true; // 5 characters in a row like 12345 / abcde / 54321
    } else run = 1;
  }
  const letters = s.replace(/[^a-z]/g, "");
  return COMMON.some((w) => letters === w || s === w || (w.length >= 6 && s.includes(w)));
}

export function checkPassword(pw: string): Record<PwRule, boolean> {
  return {
    len: pw.length >= 8,
    letter: /\p{L}/u.test(pw),
    digit: /\p{Nd}/u.test(pw),
    simple: pw.length > 0 && !tooSimple(pw),
  };
}
export const passwordOk = (pw: string) => Object.values(checkPassword(pw)).every(Boolean);
