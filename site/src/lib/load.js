// The site's data files, read in the browser. A file that fails is asked for once more, past the
// browser's own copy, before the reader sees "Could not load …".
const once = (address, options) =>
  fetch(address, options).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

/** `path`: under data/, such as "series/pce.json". */
export const getData = (path) =>
  once(`${base}data/${path}`).catch(() =>
    new Promise((go) => setTimeout(go, 500)).then(() => once(`${base}data/${path}`, { cache: "reload" })),
  );
