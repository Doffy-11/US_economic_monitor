// Notes written by hand in notes/: "My read" per section, and release notes. See notes/README.md.
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const collections = {
  reads: defineCollection({
    loader: glob({ base: "../notes", pattern: ["pulse.md", "moved.md", "breadth.md", "path.md", "gauges.md"] }),
    schema: z.object({ date: z.coerce.date() }),
  }),
  // docs/METHODS.md, shown as the Methods and glossary page.
  docs: defineCollection({
    loader: glob({ base: "../docs", pattern: "METHODS.md" }),
  }),
  releases: defineCollection({
    loader: glob({ base: "../notes", pattern: "release-*.md" }),
    schema: z.object({ title: z.string().optional(), date: z.coerce.date().optional(), author: z.string().optional() }),
  }),
};
