// "My read" notes, written by hand in notes/<section>.md. See notes/README.md.
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

export const collections = {
  reads: defineCollection({
    loader: glob({ base: "../notes", pattern: ["pulse.md", "moved.md", "breadth.md", "path.md"] }),
    schema: z.object({ date: z.coerce.date() }),
  }),
};
