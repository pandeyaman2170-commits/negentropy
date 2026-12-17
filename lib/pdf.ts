import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, PDFString, rgb } from "pdf-lib";

export type CV = {
  name: string; headline: string; contact: string[]; summary: string;
  sections: { title: string; items: { heading: string; meta: string; bullets: string[] }[] }[];
  warnings: string[];
};

const W = 595.28, H = 841.89; // A4
const black = rgb(0, 0, 0);
let fontFiles: Promise<ArrayBuffer[]> | null = null;

function loadFonts() {
  fontFiles ??= Promise.all(["regular", "bold", "italic"].map(async f => {
    const r = await fetch(`/fonts/LM-${f}.ttf`);
    if (!r.ok) throw new Error("Could not load the resume font.");
    return r.arrayBuffer();
  })).catch(e => { fontFiles = null; throw e; });
  return fontFiles;
}

function hrefFor(text: string) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`;
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  if (/^([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(text)) return `https://${text}`;
  return "";
}

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (let word of clean(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
    if (line) lines.push(line);
    while (word.length > 1 && font.widthOfTextAtSize(word, size) > width) {
      let n = word.length;
      while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

async function render(cv: CV, scale: number, files: ArrayBuffer[]) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [R, B, I] = await Promise.all(files.map(f => doc.embedFont(f)));
  doc.setTitle(`${clean(cv.name)} - Resume`);
  doc.setAuthor(clean(cv.name));

  const M = 42 * scale, size = 10.5 * scale, lh = size * 1.25, width = W - 2 * M;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const need = (h: number) => { if (y - h < M) { page = doc.addPage([W, H]); y = H - M; } };
  const para = (text: string, font: PDFFont, s = size, x = M, w = width, center = false) => {
    for (const l of wrap(text, font, s, w)) {
      need(s * 1.25);
      y -= s * 1.25;
      page.drawText(l, { x: center ? (W - font.widthOfTextAtSize(l, s)) / 2 : x, y, size: s, font, color: black });
    }
  };
  const section = (title: string) => {
    need(lh * 4);
    y -= lh * 0.55;
    para(clean(title).toUpperCase(), B, size * 1.08);
    y -= 4 * scale;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: black });
    y -= 2 * scale;
  };

  para(cv.name, B, 22 * scale, M, width, true);
  if (clean(cv.headline)) { y -= 2 * scale; para(cv.headline, I, size * 1.05, M, width, true); }
  const contact = (cv.contact || []).map(clean).filter(Boolean);
  if (contact.length) {
    y -= 2 * scale;
    const s = size * 0.95, sep = "  |  ", sw = R.widthOfTextAtSize(sep, s);
    const rows: string[][] = [[]];
    let used = 0;
    for (const c of contact) {
      const w = R.widthOfTextAtSize(c, s);
      if (rows[rows.length - 1].length && used + sw + w > width) { rows.push([]); used = 0; }
      used += (rows[rows.length - 1].length ? sw : 0) + w;
      rows[rows.length - 1].push(c);
    }
    for (const row of rows) {
      if (row.length === 1 && R.widthOfTextAtSize(row[0], s) > width) { para(row[0], R, s, M, width, true); continue; }
      need(s * 1.25);
      y -= s * 1.25;
      let x = (W - R.widthOfTextAtSize(row.join(sep), s)) / 2;
      row.forEach((c, i) => {
        if (i) { page.drawText(sep, { x, y, size: s, font: R, color: black }); x += sw; }
        const w = R.widthOfTextAtSize(c, s), href = hrefFor(c);
        page.drawText(c, { x, y, size: s, font: R, color: black });
        if (href) page.node.addAnnot(doc.context.register(doc.context.obj({
          Type: "Annot", Subtype: "Link", Rect: [x, y - 2, x + w, y + s], Border: [0, 0, 0],
          A: { Type: "Action", S: "URI", URI: PDFString.of(encodeURI(href).replace(/[()]/g, escape)) },
        })));
        x += w;
      });
    }
  }
  if (clean(cv.summary)) { section("Summary"); para(cv.summary, R); }

  for (const sec of cv.sections || []) {
    section(sec.title);
    (sec.items || []).forEach((it, i) => {
      if (i) y -= 3 * scale;
      need(lh * 2);
      const head = clean(it.heading), meta = clean(it.meta);
      const mw = meta ? I.widthOfTextAtSize(meta, size) : 0;
      if (head && meta && mw < width * 0.42) {
        const top = y;
        para(head, B, size, M, width - mw - 12);
        page.drawText(meta, { x: W - M - mw, y: top - lh, size, font: I, color: black });
      } else {
        if (head) para(head, B);
        if (meta) para(meta, I);
      }
      for (const b of it.bullets || []) {
        if (!clean(b)) continue;
        need(lh);
        page.drawText("•", { x: M + 5 * scale, y: y - lh, size, font: R, color: black });
        para(b, R, size, M + 17 * scale, width - 17 * scale);
      }
    });
  }
  return { bytes: await doc.save(), pages: doc.getPageCount() };
}

export async function buildPdf(cv: CV, onePage: boolean) {
  const files = await loadFonts();
  let out = await render(cv, 1, files);
  // Shrink gradually, but stop at about 9pt so the text stays readable.
  for (let s = 0.98; onePage && out.pages > 1 && s >= 0.859; s -= 0.02) out = await render(cv, s, files);
  return out;
}
