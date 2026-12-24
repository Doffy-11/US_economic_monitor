const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * |value| with `digits` decimals, rounded once and half up on its decimal digits: the value is
 * first taken to eight decimals (the data's precision, which removes floating-point noise such
 * as 0.15000000000000568 or 32.24999999999998), then rounded half up, so 0.15 shows as 0.2 and
 * 32.25 as 32.3. (toFixed alone would round the binary value: 0.15 would show as 0.1.)
 */
export function fixed(value, digits) {
  const text = Math.abs(value).toFixed(8);
  const [whole, frac] = text.split(".");
  const kept = whole + frac.slice(0, digits);
  const up = Number(frac[digits] ?? 0) >= 5;
  const n = BigInt(kept) + (up ? 1n : 0n);
  const s = n.toString().padStart(digits + 1, "0");
  return digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s;
}

/** A rate: one decimal (two with `digits` 2), a true minus sign, and no sign on a value that
 * rounds to zero, so never "−0.0" or "−0.00". A missing value is an en dash. */
export function rate(value, digits = 1) {
  if (value === null || value === undefined) return "–";
  const text = fixed(value, digits);
  return value < 0 && Number(text) !== 0 ? `−${text}` : text;
}

/** Decimals for a rate: two for m/m (key "mm", horizon 1 or "m/m"), one for the others. */
export const digitsOf = (key) => (key === "mm" || key === 1 || key === "1" || key === "m/m" ? 2 : 1);
/** A rate at its own precision: m/m with two decimals, the others with one. */
export const rateOf = (key, value) => rate(value, digitsOf(key));

/** A signed value (+ or −) with `digits` decimals; one that rounds to zero has no sign: "0.00". */
export function signed(value, digits = 2) {
  if (value === null || value === undefined) return "–";
  const text = fixed(value, digits);
  if (Number(text) === 0) return text;
  return `${value < 0 ? "−" : "+"}${text}`;
}

/** A count, such as thousands of jobs: no decimals, commas, and a sign when asked: "159,209", "+47". */
export function whole(value, sign = false) {
  if (value === null || value === undefined) return "–";
  const text = fixed(value, 0);
  if (Number(text) === 0) return text;
  return `${value < 0 ? "−" : sign ? "+" : ""}${text.replace(/\B(?=(\d{3})+$)/g, ",")}`;
}

/** A count with `digits` decimals, commas, and a sign when asked: "24,371.4", "+24.5", "−6". */
export function count(value, digits = 0, sign = false) {
  if (value === null || value === undefined) return "–";
  const [n, part] = fixed(value, digits).split(".");
  const text = part ? `${n.replace(/\B(?=(\d{3})+$)/g, ",")}.${part}` : n.replace(/\B(?=(\d{3})+$)/g, ",");
  return Number(`${n}.${part ?? 0}`) === 0 ? text : `${value < 0 ? "−" : sign ? "+" : ""}${text}`;
}

/** The scale of a level: from zero, unless its values stay in the upper half of that range (a
 * participation rate); then around the values. [low, high] */
export function scale(values) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  if (low < high / 2) return [Math.min(0, low), Math.max(0, high)];
  const pad = (high - low || 1) * 0.08;
  return [low - pad, high];
}

/** The scale of a diffusion index: around its values and 50, never from zero. */
export function around(values) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return [low - (high - low || 1) * 0.08, high];
}

export const rounded = (value) => Number(value.toFixed(1));

/** "2026-11" -> "Nov 2026" */
export const month = (key) => `${NAMES[key.slice(5, 7) - 1]} ${key.slice(0, 4)}`;
/** A quarter, named from its last month: "2026-09" is "Q3 2026". */
export const quarter = (key) => `Q${Math.ceil(Number(key.slice(5, 7)) / 3)} ${key.slice(0, 4)}`;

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
  const text = fixed(value, 2);
  if (Number(text) === 0) return text;
  return (value < 0 ? "−" : sign ? "+" : "") + text;
}

/** "Car insurance" -> "car insurance", for use inside a sentence. */
export const inline = (name) => name[0].toLowerCase() + name.slice(1);

export const list = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
