import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";

// config/page.yaml sets `domain` once a custom domain is chosen. Without it, GitHub Pages
// serves the site under the repository name. Only the two lines needed are read here.
const page = readFileSync(new URL("../config/page.yaml", import.meta.url), "utf8");
const value = (key) => (page.match(new RegExp(`^${key}:[ \\t]*([^#\\n]*)`, "m"))?.[1] ?? "").trim();
const domain = value("domain");
const repository = new URL(value("repository"));
const [owner, name] = repository.pathname.split("/").filter(Boolean);

export default defineConfig({
  output: "static",
  devToolbar: { enabled: false },
  site: domain ? `https://${domain}` : `https://${owner.toLowerCase()}.github.io`,
  base: domain ? "/" : `/${name}/`,
});
