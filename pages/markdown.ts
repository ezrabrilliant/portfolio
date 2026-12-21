// The written pages' source format: a Markdown file with a short header of `key: value` lines between two `---` lines.
// A line of its own that reads `::name argument` is an embed: a live demo or a figure the page builder fills in.

import { marked } from "marked";

export interface Doc {
  meta: Record<string, string>;
  body: string;
}

/** What an embed line turns into: HTML for the name it was given, with the rest of the line as its argument. */
export type Embeds = Record<string, (arg: string) => string>;

/** Splits a source file into its header and its Markdown. A file with no header is all body. */
export function parseDoc(source: string): Doc {
  const text = source.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) meta[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return { meta, body: text.slice(m[0].length) };
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Markdown to HTML. An embed line is replaced before Markdown sees it, and stands as a block of its own. An embed the
 * builder does not know is an error: a page must not go out with a hole where its demo should be.
 */
export function renderMarkdown(body: string, embeds: Embeds = {}): string {
  const filled = body
    .split("\n")
    .map((line) => {
      const m = /^::([a-z-]+)\s*(.*)$/.exec(line);
      if (!m) return line;
      const make = embeds[m[1]];
      if (!make) throw new Error(`unknown embed "::${m[1]}"`);
      return `\n${make(m[2].trim())}\n`;
    })
    .join("\n");
  return marked.parse(filled, { async: false, gfm: true });
}
