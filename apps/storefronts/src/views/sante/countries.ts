/* The country picker of the sign-in mobile box (SIGNIN-COUNTRY-DROPDOWN, ClickUp z8uq9mrr6p). Philippines +63 is the default.
   `max` is the longest national number in digits (no leading 0): the box is bounded to it, and the number is sent to Django as E.164 (+dial + digits).
   The backend takes any E.164 number, so this list is only the choices offered. */
export type Country = { iso: string; name: string; dial: string; max: number; min: number };

export const DEFAULT_COUNTRY = "PH";

export const COUNTRIES: readonly Country[] = [
  { iso: "PH", name: "Philippines", dial: "63", min: 10, max: 10 },
  { iso: "US", name: "United States", dial: "1", min: 10, max: 10 },
  { iso: "CA", name: "Canada", dial: "1", min: 10, max: 10 },
  { iso: "GB", name: "United Kingdom", dial: "44", min: 9, max: 10 },
  { iso: "AE", name: "United Arab Emirates", dial: "971", min: 8, max: 9 },
  { iso: "SA", name: "Saudi Arabia", dial: "966", min: 9, max: 9 },
  { iso: "QA", name: "Qatar", dial: "974", min: 8, max: 8 },
  { iso: "KW", name: "Kuwait", dial: "965", min: 8, max: 8 },
  { iso: "BH", name: "Bahrain", dial: "973", min: 8, max: 8 },
  { iso: "OM", name: "Oman", dial: "968", min: 8, max: 8 },
  { iso: "SG", name: "Singapore", dial: "65", min: 8, max: 8 },
  { iso: "HK", name: "Hong Kong", dial: "852", min: 8, max: 8 },
  { iso: "MO", name: "Macau", dial: "853", min: 8, max: 8 },
  { iso: "TW", name: "Taiwan", dial: "886", min: 9, max: 9 },
  { iso: "JP", name: "Japan", dial: "81", min: 9, max: 10 },
  { iso: "KR", name: "South Korea", dial: "82", min: 9, max: 10 },
  { iso: "CN", name: "China", dial: "86", min: 11, max: 11 },
  { iso: "IN", name: "India", dial: "91", min: 10, max: 10 },
  { iso: "AU", name: "Australia", dial: "61", min: 9, max: 9 },
  { iso: "NZ", name: "New Zealand", dial: "64", min: 8, max: 10 },
  { iso: "MY", name: "Malaysia", dial: "60", min: 9, max: 10 },
  { iso: "ID", name: "Indonesia", dial: "62", min: 9, max: 12 },
  { iso: "TH", name: "Thailand", dial: "66", min: 9, max: 9 },
  { iso: "VN", name: "Vietnam", dial: "84", min: 9, max: 10 },
  { iso: "BN", name: "Brunei", dial: "673", min: 7, max: 7 },
  { iso: "IT", name: "Italy", dial: "39", min: 9, max: 10 },
  { iso: "ES", name: "Spain", dial: "34", min: 9, max: 9 },
  { iso: "DE", name: "Germany", dial: "49", min: 10, max: 11 },
  { iso: "FR", name: "France", dial: "33", min: 9, max: 9 },
  { iso: "IE", name: "Ireland", dial: "353", min: 9, max: 9 },
  { iso: "NL", name: "Netherlands", dial: "31", min: 9, max: 9 },
  { iso: "CH", name: "Switzerland", dial: "41", min: 9, max: 9 },
  { iso: "SE", name: "Sweden", dial: "46", min: 7, max: 10 },
  { iso: "NO", name: "Norway", dial: "47", min: 8, max: 8 },
  { iso: "IL", name: "Israel", dial: "972", min: 8, max: 9 },
  { iso: "JO", name: "Jordan", dial: "962", min: 8, max: 9 },
  { iso: "CY", name: "Cyprus", dial: "357", min: 8, max: 8 },
  { iso: "MX", name: "Mexico", dial: "52", min: 10, max: 10 },
  { iso: "BR", name: "Brazil", dial: "55", min: 10, max: 11 },
];

export const countryOf = (iso: string | null | undefined): Country => COUNTRIES.find((c) => c.iso === iso) ?? COUNTRIES[0];
export const countryIso = (iso: string | null | undefined): string => countryOf(iso).iso;

/** The typed national number as the E.164 number Django takes. A Philippine number reads as it always has (09.., 9.., 639.., +63..). Another country: the digits, a leading 0 or the country's own code dropped, then +dial. "" when no digits. */
export function e164Of(iso: string | null | undefined, raw: string): string {
  const c = countryOf(iso);
  let d = raw.replace(/\D/g, "");
  if (!d) return "";
  if (c.iso === "PH") {
    if (d.startsWith("639")) d = d.slice(2);
    else if (d.startsWith("0")) d = d.slice(1);
    return `+63${d}`;
  }
  if (d.startsWith(c.dial) && d.length > c.max) d = d.slice(c.dial.length);
  if (d.startsWith("0")) d = d.slice(1);
  return d ? `+${c.dial}${d}` : "";
}
