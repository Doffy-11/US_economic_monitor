/** Release notes, newest first. The date comes from the file name: release-YYYY-MM-DD.md. */
export function sorted(entries) {
  return entries
    .map((e) => ({ ...e, date: e.id.replace(/^release-/, "") }))
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date))
    .sort((a, b) => b.date.localeCompare(a.date));
}
