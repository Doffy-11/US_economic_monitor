const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** One decimal, with a true minus sign. A missing value is an en dash. */
export function rate(value) {
  if (value === null || value === undefined) return "–";
  const text = Math.abs(value).toFixed(1);
  return value < 0 && text !== "0.0" ? `−${text}` : text;
}

export const rounded = (value) => Number(value.toFixed(1));

/** "2026-11" -> "Nov 2026" */
export const month = (key) => `${NAMES[key.slice(5, 7) - 1]} ${key.slice(0, 4)}`;
/** "Nov 26", for narrow table columns on phones. */
export const shortMonth = (key) => `${NAMES[key.slice(5, 7) - 1]} ${key.slice(2, 4)}`;

/** "2026-11" -> "November" or "November 2026" */
export const longMonth = (key, year = true) =>
  LONG[key.slice(5, 7) - 1] + (year ? ` ${key.slice(0, 4)}` : "");

/** "2026-12-20" -> "20 Dec 2026" */
export const day = (iso) => `${Number(iso.slice(8, 10))} ${month(iso.slice(0, 7))}`;

export const shift = (key, by) => {
  const total = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 + by;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
};

/** Percentage points: two decimals, because monthly contributions are small. */
export function points(value, sign = false) {
  const text = Math.abs(value).toFixed(2);
  if (text === "0.00") return text;
  return (value < 0 ? "−" : sign ? "+" : "") + text;
}

/** "Car insurance" -> "car insurance", for use inside a sentence. */
export const inline = (name) => name[0].toLowerCase() + name.slice(1);

export const list = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
