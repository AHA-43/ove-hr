/** Mobile-number accounts use a synthetic email (same rule as public.phone_email and the phone-signup function). */
export function phoneDigits(p: string) {
  let x = String(p || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\D/g, "");
  if (x.startsWith("00")) x = x.slice(2);
  else if (x.startsWith("05") && x.length === 10) x = "966" + x.slice(1);
  else if (x.startsWith("5") && x.length === 9) x = "966" + x;
  return x;
}
export const phoneEmail = (p: string) => `${phoneDigits(p)}@phone.ove-hr.app`;
