// Build-time access to data/processed, the only source of numbers on the page.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const folder = resolve(process.cwd(), "../data/processed");

export const readText = (name) => readFileSync(resolve(folder, name), "utf8");
export const readJson = (name) => JSON.parse(readText(name));
