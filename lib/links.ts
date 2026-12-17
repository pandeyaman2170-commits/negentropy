import mammoth from "mammoth";

// Hyperlinks live outside the visible text in both PDF and DOCX files.
export async function extractLinks(file: File): Promise<string[]> {
  const buf = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  const found: string[] = [];
  try {
    if (name.endsWith(".pdf")) {
      const { getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      for (let i = 1; i <= Math.min(pdf.numPages, 10); i++)
        for (const a of await (await pdf.getPage(i)).getAnnotations())
          if (a.subtype === "Link" && typeof a.url === "string") found.push(a.url);
    } else if (name.endsWith(".docx")) {
      const { value } = await mammoth.convertToHtml({ buffer: buf });
      for (const m of value.matchAll(/href="([^"]+)"/g)) found.push(m[1].replace(/&amp;/g, "&"));
    }
  } catch (e) {
    console.error("Could not read links", e);
  }
  return [...new Set(found)].filter(u => /^https?:\/\//i.test(u) && u.length < 500).slice(0, 30);
}

const short = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
const PROFILES: [RegExp, RegExp][] = [
  [/linked\s?in/i, /linkedin\.com\/in\//i],
  [/git\s?hub/i, /github\.com\//i],
  [/leet\s?code/i, /leetcode\.com\//i],
  [/codeforces/i, /codeforces\.com\//i],
  [/codechef/i, /codechef\.com\//i],
];

// Replace bare labels like "LinkedIn" in the contact line with the real profile URL.
export function fillContactLinks(contact: unknown, links: string[]): unknown {
  if (!Array.isArray(contact)) return contact;
  return contact.map(item => {
    const text = String(item);
    if (/\w\.[a-z]{2,}\//i.test(text)) return text;
    for (const [label, host] of PROFILES) {
      const url = label.test(text) && links.filter(l => host.test(l)).sort((x, y) => x.length - y.length)[0];
      if (url) return short(url);
    }
    return text;
  });
}
