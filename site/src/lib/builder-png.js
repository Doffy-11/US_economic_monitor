// "Download image (PNG)": the charts as shown, redrawn at a fixed width with names at the line
// ends, with title, units, sources, credits and the address of the site.
import { TEXT } from "./figure.js";

const WIDTH = 1100;
const PAD = 32;
const SCALE = 2;

/** Colors are CSS variables on the page; an image needs their values. */
const values = () => {
  const style = getComputedStyle(document.documentElement);
  return (text) =>
    text.replace(/var\((--[\w-]+)\)/g, (_, name) => {
      let v = style.getPropertyValue(name).trim();
      for (let i = 0; i < 4 && v.startsWith("var("); i++) v = style.getPropertyValue(v.slice(4, -1)).trim();
      return v.replaceAll('"', "'");
    });
};

/** The page's text font as a data address, so the image uses the same letters. */
async function font() {
  try {
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) {
        const text = rule.cssText ?? "";
        if (!text.startsWith("@font-face") || !/Inter/.test(text) || !/U\+0+-0*FF/i.test(text)) continue;
        const address = text.match(/url\("?([^")]+)"?\)/)?.[1];
        const data = await (await fetch(new URL(address, sheet.href ?? location.href))).blob();
        const url = await new Promise((done) => {
          const reader = new FileReader();
          reader.onload = () => done(reader.result);
          reader.readAsDataURL(data);
        });
        return `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(${url})}`;
      }
    }
  } catch {
    /* the system font is used instead */
  }
  return "";
}

function wrap(context, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

/** `blocks`: [{title, subtitle, draw(width) -> svg, height}]; `notes`: lines of text. */
export async function toPng(blocks, notes) {
  const resolve = values();
  const face = await font();
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const family = resolve("var(--sans)");
  const inner = WIDTH - 2 * PAD;
  c.font = `400 ${TEXT}px ${family}`;
  const foot = notes.flatMap((n) => wrap(c, n, inner));
  const titles = blocks.map((b) => {
    c.font = `600 20px ${family}`;
    return wrap(c, b.title, inner);
  });
  const height =
    PAD * 2 +
    blocks.reduce((sum, b, i) => sum + titles[i].length * 26 + 24 + b.height + 24, 0) +
    foot.length * 19;
  canvas.width = WIDTH * SCALE;
  canvas.height = height * SCALE;
  c.scale(SCALE, SCALE);
  c.fillStyle = resolve("var(--surface)");
  c.fillRect(0, 0, WIDTH, height);
  c.textBaseline = "top";
  let y = PAD;
  for (const [i, b] of blocks.entries()) {
    c.fillStyle = resolve("var(--ink)");
    c.font = `600 20px ${family}`;
    for (const line of titles[i]) {
      c.fillText(line, PAD, y);
      y += 26;
    }
    c.fillStyle = resolve("var(--muted)");
    c.font = `400 14px ${family}`;
    c.fillText(b.subtitle, PAD, y);
    y += 24;
    const svg = b.draw(inner);
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("font-family", family);
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `${face} svg,text{font-family:${family};font-size:${TEXT}px}`;
    svg.prepend(style);
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolve(new XMLSerializer().serializeToString(svg)))}`;
    await image.decode();
    c.drawImage(image, PAD, y, inner, b.height);
    y += b.height + 24;
  }
  c.fillStyle = resolve("var(--muted)");
  c.font = `400 ${TEXT}px ${family}`;
  for (const line of foot) {
    c.fillText(line, PAD, y);
    y += 19;
  }
  return new Promise((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("no image"))), "image/png"),
  );
}
