const DIGITS = "০১২৩৪৫৬৭৮৯";

/** UI counters only; never use for identifiers or answer validation. */
export function bengaliNumber(value: number | string): string {
  return String(value).replace(/[0-9]/g, digit => DIGITS[Number(digit)]);
}
