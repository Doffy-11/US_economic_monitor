// One monthly chart with everything around it: title, unit line, legend, readout, crosshair,
// numbers table and CSV. Used by Contributions over time and Inflation expectations.
import * as fig from "./figure.js";
import { LETTERS, drawLines, sample } from "./builder-chart.js";
import { register } from "./csv.js";
import { month, rate, signed } from "./format.js";
import { drawStack, PARTS } from "./stack-chart.js";

const node = (tag, props = {}, ...kids) => {
  const out = Object.assign(document.createElement(tag), props);
  out.append(...kids);
  return out;
};

/**
 * Draw into the figure `id` (TimeFigure.astro). `spec`:
 *  - kind: "stack" (quarterly: one bar a quarter) or "lines"; title; unit ("Percent"); csv: {name, columns, source}
 *  - names: one per value (as in the readout and the CSV); short: the names at the line ends
 *  - rows: [{month, values, line}] in the period shown, oldest first; line: the name of the total
 *  - own: series with values at their own dates (`published`, one per line: "quarterly" or null).
 *    Months with no value at all are left out, and the readout at rest gives each its own latest when they differ
 *    `breaks`: quarterly lines stop at a quarter without a value; rhythm: the words for the dates;
 *    nameOf(month, i): a month's name, for series i or for them all
 *  - reference: a level to mark (2, for the 2% goal); csv: null when the view is not offered as a file
 *  - status: (i, month) => "to date", "preliminary" or "" for a value of series i
 *  - write: a value with its unit, where it is not a percentage; lineCell: the total in the numbers table; lineUnit: the unit of `line`; scale: the
 *    unit of lib/builder-view.js whose axis the lines have ("pct"). reference can be {value, label}
 *  - colors: of a stack's parts, where they are not the first ones in order
 *  - digits; signedValues; suffix ("%", " pp"); looks: a style per line; gaps: months never published
 */
export function show(id, spec) {
  const root = document.getElementById(id);
  const plot = root.querySelector(".plot");
  const width = Math.max(260, Math.floor(root.clientWidth));
  const { names } = spec;
  const has = (v) => v !== null && v !== undefined;
  const rows = spec.own
    ? spec.rows.filter((r) => r.values.some(has) || (spec.breaks && /-(03|06|09|12)$/.test(r.month)))
    : spec.rows;
  // series start and end in different months: a period can hold none of this one's values
  const some = rows.some((r) => r.values.some((v) => v !== null && v !== undefined));
  for (const b of document.querySelectorAll(`[data-csv-view="${id}"]`)) {
    b.disabled = !some;
    if (some) b.removeAttribute("aria-describedby");
    else b.setAttribute("aria-describedby", plot.id || (plot.id = `${id}-plot`));
  }
  if (!some) {
    root.querySelector(".figure-title").textContent = spec.title;
    for (const part of [".figure-unit", ".chart-readout"]) root.querySelector(part).textContent = "";
    root.querySelector(".figure-legend").hidden = true;
    document.getElementById(`${plot.id}-numbers`)?.replaceChildren();
    document.getElementById(`${plot.id}-desc`)?.replaceChildren();
    plot.replaceChildren(node("p", { className: "state-empty", textContent: "No data for this period." }));
    return;
  }
  const [first, last] = [rows[0].month, rows.at(-1).month];
  const val = (v, i) =>
    v === null || v === undefined
      ? "not available"
      : spec.write
        ? spec.write(v, i)
        : `${spec.signedValues ? signed(v, spec.digits) : rate(v, spec.digits)}${spec.suffix}`;
  const state = (v, i, m) => {
    const s = has(v) && spec.status?.(i, m);
    return s ? `, ${s}` : "";
  };
  const total = (v) =>
    v === null || v === undefined ? "not available" : spec.write ? spec.write(v) : `${rate(v, spec.digits)}%`;
  const named = (m, i) => (spec.nameOf ? spec.nameOf(m, i) : month(m));
  const say = (r) =>
    `${named(r.month)}: ${[...(spec.line ? [`${spec.line} ${total(r.line)}`] : []), ...names.map((n, i) => (spec.own && !has(r.values[i]) ? null : `${spec.line ? n[0].toLowerCase() + n.slice(1) : n} ${val(r.values[i], i)}${state(r.values[i], i, r.month)}`)).filter(Boolean)].join("; ") || "not available"}${spec.also ? spec.also(r) : ""}`;
  const rhythm = spec.rhythm
    ? spec.rhythm
    : spec.quarterly
      ? "quarterly"
      : spec.published?.every(Boolean)
        ? "at the dates of the source"
        : spec.published?.some(Boolean)
          ? "monthly or at the dates of the source"
          : "monthly";
  root.querySelector(".figure-title").textContent = spec.title;
  root.querySelector(".figure-unit").textContent =
    `${spec.unit}, ${rhythm}, ${spec.quarterly ? named(first) : month(first)} to ${spec.quarterly ? named(last) : month(last)}.`;
  const legend = root.querySelector(".figure-legend");
  legend.hidden = spec.kind !== "stack";
  let drawn;
  if (spec.kind === "stack") {
    legend.replaceChildren(
      ...names.map((n, i) => {
        const box = node("span", { className: "swatch" });
        box.style.background = PARTS[spec.colors?.[i] ?? i];
        return node("span", { className: "legend-item" }, box, ` ${n}`);
      }),
      ...(spec.line
        ? [
            node(
              "span",
              { className: "legend-item" },
              node("span", { className: "swatch-line" }),
              ` ${spec.line}`,
            ),
          ]
        : []),
    );
    drawn = drawStack(rows, {
      width,
      parts: names,
      line: spec.line,
      label: spec.title,
      gaps: spec.gaps,
      tick: spec.tick,
      quarterly: spec.quarterly,
      colors: spec.colors,
    });
  } else {
    const lines = names.map((n, i) => ({
      entry: { name: spec.short?.[i] ?? n, published: spec.published?.[i], gaps: spec.gapsOf?.[i] },
      rate: "val",
      rateLabel: "",
      slot: i,
      look: spec.looks?.[i],
      points: rows
        .map((r) => ({ month: r.month, value: r.values[i] ?? null }))
        .filter(
          (p) => !spec.published?.[i] || p.value !== null || (spec.breaks && /-(03|06|09|12)$/.test(p.month)),
        ),
    }));
    // on a phone, long names at the line ends would leave the lines no room: letters there, names above
    const letters =
      width < 480 && names.length > 1 && Math.max(...lines.map((l) => l.entry.name.length)) > 10;
    legend.hidden = !letters;
    if (letters)
      legend.replaceChildren(
        ...lines.map((l, i) =>
          node(
            "span",
            { className: "legend-item" },
            node("b", { textContent: LETTERS[i] }),
            " ",
            sample(i, 26, l.look),
            ` ${l.entry.name}`,
          ),
        ),
      );
    drawn = drawLines(
      { unit: spec.scale ?? "pct", lines },
      { from: first, to: last },
      {
        width,
        letters,
        label: spec.title,
        gaps: spec.gaps,
        ...(spec.reference
          ? {
              reference: spec.reference.label
                ? spec.reference
                : { value: spec.reference, label: `${spec.reference}%` },
            }
          : {}),
      },
    );
    drawn.rows = drawn.rows.map((r) => ({ ...rows.find((x) => x.month === r.month), date: r.date }));
  }
  plot.replaceChildren(drawn.figure);
  const readout = root.querySelector(".chart-readout");
  // months at the end with no value yet (series end in different months) are not the latest
  const latest = drawn.rows.findLast((r) => r.values.some((v) => v !== null && v !== undefined));
  // one period for all the lines is given once; each line's own only where they differ
  const ends = names.map((n, i) => ({ n, i, r: rows.findLast((x) => has(x.values[i])) })).filter((e) => e.r);
  const apart = spec.own && new Set(ends.map((e) => named(e.r.month, e.i))).size > 1;
  const rest = apart
    ? `Latest: ${ends.map(({ n, i, r }) => `${n} ${val(r.values[i], i)} (${named(r.month, i)}${state(r.values[i], i, r.month)})`).join("; ")}`
    : say(latest);
  fig.crosshair(drawn.figure, drawn.rows, say, readout, (r) => r.month, rest);
  const cell = (v) =>
    v === null || v === undefined
      ? "–"
      : spec.cell
        ? spec.cell(v)
        : spec.signedValues
          ? signed(v, spec.digits)
          : rate(v, spec.digits);
  fig.describe(
    plot,
    drawn.figure,
    `${spec.kind !== "stack" ? "Line" : names.length > 1 ? "Stacked bar" : "Bar"} chart: ${spec.title}, ${rhythm}, from ${spec.quarterly ? named(first) : month(first)} to ${spec.quarterly ? named(last) : month(last)}. ${apart ? rest : `Latest, ${rest}`}.`,
    [
      spec.quarterly ? "Quarter" : "Month",
      ...(spec.line ? [`${spec.line}, ${spec.lineUnit ?? "%"}`] : []),
      ...names,
      ...(spec.extra ? [spec.extra.name] : []),
    ],
    rows.map((r) => [
      named(r.month),
      ...(spec.line
        ? [
            r.line === null
              ? "–"
              : spec.lineCell
                ? spec.lineCell(r.line)
                : spec.cell
                  ? spec.cell(r.line)
                  : rate(r.line, spec.digits),
          ]
        : []),
      ...names.map((_, i) => `${cell(r.values[i])}${state(r.values[i], i, r.month)}`),
      ...(spec.extra ? [cell(spec.extra.of(r))] : []),
    ]),
  );
  // in the file, a column names the series whose value is not final, when one is shown
  const notFinal = rows.map((r) =>
    names
      .map((n, i) => (state(r.values[i], i, r.month) ? `${n}: ${spec.status(i, r.month)}` : ""))
      .filter(Boolean)
      .join("; "),
  );
  const status = notFinal.some(Boolean);
  if (spec.csv)
    register(id, () => ({
      name: spec.csv.name,
      columns: [
        spec.quarterly ? "quarter" : "month",
        ...(spec.line ? [`${spec.line}, ${spec.lineUnit ?? "%"}`] : []),
        ...names.map((n) => `${n}, ${spec.csv.unit}`),
        ...(spec.extra ? [`${spec.extra.name}, ${spec.csv.unit}`] : []),
        ...(status ? ["status"] : []),
        "source",
      ],
      rows: rows.map((r, n) => [
        spec.quarterly ? named(r.month) : r.month,
        ...(spec.line ? [r.line] : []),
        ...r.values,
        ...(spec.extra ? [spec.extra.of(r)] : []),
        ...(status ? [notFinal[n]] : []),
        spec.csv.source,
      ]),
    }));
}
