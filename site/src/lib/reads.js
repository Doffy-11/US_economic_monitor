/** The note for a section, if it was written for the latest release. */
export const current = (notes, section, latest) =>
  notes.find((n) => n.id === section && latest && n.data.date.toISOString().slice(0, 10) === latest);
