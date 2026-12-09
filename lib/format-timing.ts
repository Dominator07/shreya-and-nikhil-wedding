/** Format common 12-hour and 24-hour time inputs consistently for guests. */
export function formatTiming(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(?:12\s*)?noon\b/gi, "12:00 pm")
    .replace(/\b(?:12\s*)?midnight\b/gi, "12:00 am")
    .replace(/\b(0?[1-9]|1[0-2])\s*(?::\s*([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi, (_match, hour: string, minute: string | undefined, meridiem: string) => {
      const suffix = meridiem.toLowerCase().startsWith("a") ? "am" : "pm";
      return `${Number(hour)}:${minute ?? "00"} ${suffix}`;
    })
    .replace(/\b(0?\d|1\d|2[0-3]):([0-5]\d)\b(?!\s*(?:a\.?m\.?|p\.?m\.?))/gi, (_match, hour: string, minute: string) => {
      const hour24 = Number(hour);
      const suffix = hour24 < 12 ? "am" : "pm";
      const hour12 = hour24 % 12 || 12;
      return `${hour12}:${minute} ${suffix}`;
    })
    .replace(/(\d{1,2}:\d{2} (?:am|pm))\s*(?:-|–|—|\bto\b|\buntil\b|\bthrough\b)\s*(?=\d{1,2}:)/gi, "$1 - ");
}
