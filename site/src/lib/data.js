// Build-time access to data/processed, the only source of numbers on the page.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const folder = resolve(process.cwd(), "../data/processed");

export const readText = (name) => readFileSync(resolve(folder, name), "utf8");
export const readJson = (name) => JSON.parse(readText(name));

// One top-level value of config/page.yaml, read at build time (as astro.config.mjs does).
const pageYaml = readFileSync(resolve(process.cwd(), "../config/page.yaml"), "utf8");
export const pageSetting = (key) =>
  (pageYaml.match(new RegExp(`^${key}:[ \\t]*([^#\\n]*)`, "m"))?.[1] ?? "").trim();
/** Whether pages carry a robots "noindex" tag: on unless config/page.yaml says false. */
export const noindex = () => pageSetting("noindex") !== "false";
