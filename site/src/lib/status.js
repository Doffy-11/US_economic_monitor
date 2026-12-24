// Whether a value is final. A month of daily data that is still running is "to date"; a value its
// publisher will replace is "preliminary"; one from the advance report on durable goods is "advance". Only a series' latest month can be one.

/** "to date", "preliminary", "advance" or "" for the value at `month` of a series whose latest is `latest`. */
export const statusOf = (series, latest, month) => (month !== latest ? "" : series.to_date ? "to date" : series.preliminary ? "preliminary" : series.advance ? "advance" : "");
/** The same, after a month or a value: ", to date", or nothing. */
export const statusAfter = (series, latest, month) => { const s = statusOf(series, latest, month); return s && `, ${s}`; };
