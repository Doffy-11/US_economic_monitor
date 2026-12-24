// A Lighthouse accessibility score of at least 95 on every page. Needs a
// running preview (or BASE), Chrome, and network the first time, as npx fetches Lighthouse:
//   node test/browser/lighthouse.mjs      LIGHTHOUSE=path/to/lighthouse uses an installed copy
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
const LEAST = 95;
const PAGES = [
  "inflation/",
  "chart-builder/",
  "inflation/all-measures/",
  "inflation/pce/?pce-show=categories",
  "inflation/pce/?parts-split=goods",
  "inflation/what-moved-this-month/",
  "inflation/how-widespread/",
  "inflation/expectations/",
  "inflation/path-to-2-percent/",
  "methods/",
];
const [command, ...first] = process.env.LIGHTHOUSE
  ? [process.env.LIGHTHOUSE]
  : ["npx", "--yes", "lighthouse@13.9.1"];

async function score(path) {
  const { stdout } = await run(
    command,
    [
      ...first,
      BASE + path,
      "--only-categories=accessibility",
      "--output=json",
      "--quiet",
      "--chrome-flags=--headless=new",
    ],
    { maxBuffer: 1 << 28 },
  );
  const report = JSON.parse(stdout);
  const failed = Object.values(report.audits)
    .filter((a) => a.score === 0 && a.scoreDisplayMode === "binary")
    .map((a) => a.id);
  return { path: path || "/", score: Math.round(report.categories.accessibility.score * 100), failed };
}

const waiting = [...PAGES];
const results = [];
await Promise.all(
  [1, 2, 3].map(async () => {
    while (waiting.length) results.push(await score(waiting.shift()));
  }),
);
for (const r of results)
  console.log(`${r.score}  ${r.path}${r.failed.length ? `  ${r.failed.join(", ")}` : ""}`);
if (results.some((r) => r.score < LEAST)) process.exitCode = 1;
