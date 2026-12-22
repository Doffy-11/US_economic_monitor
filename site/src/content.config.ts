// Notes written by hand in notes/: "My read" per section, and release notes. See notes/README.md.
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const collections = {
  reads: defineCollection({
    loader: glob({ base: "../notes", pattern: ["pulse.md", "moved.md", "breadth.md", "path.md", "gauges.md"] }),
    schema: z.object({ date: z.coerce.date() }),
  }),
  // The Methods and glossary page, written for readers (site/content/methods.md). The full
  // developer reference, with files, settings, checks and history, is docs/METHODS.md.
  docs: defineCollection({
    loader: glob({ base: "./content", pattern: "methods.md" }),
  }),
  releases: defineCollection({
    loader: glob({ base: "../notes", pattern: "release-*.md" }),
    schema: z.object({ title: z.string().optional(), date: z.coerce.date().optional(), author: z.string().optional() }),
  }),
};
