import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NodeHtmlMarkdown } from "node-html-markdown";

const dist = path.resolve("dist");
const site = new URL(process.env.PUBLIC_SITE_URL ?? "http://localhost:4321");
const privatePage = /^(?:404|account|subscribe|sign-in|sign-up|forgot-password|reset-password)(?:\.html$|\/)|^billing\/|^advertise\/(?:portal|admin)\.html$/;
const converter = new NodeHtmlMarkdown({ useInlineLinks: true });

async function* pages(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* pages(file);
    else if (entry.name.endsWith(".html")) yield file;
  }
}

function metadata(html, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const value = html.match(new RegExp(`<meta name="${escaped}" content="([^"]*)"`, "i"))?.[1];
  return value ? converter.translate(`<p>${value}</p>`).trim() : "";
}

let count = 0;
for await (const file of pages(dist)) {
  const relative = path.relative(dist, file).replaceAll(path.sep, "/");
  if (privatePage.test(relative)) continue;
  const html = await readFile(file, "utf8");
  const main = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0];
  if (!main) continue;
  const publicPath = relative === "index.html" ? "/" : `/${relative.replace(/\.html$/, "")}`;
  const canonical = new URL(publicPath, site).toString();
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const content = main
    .replace(/<(footer|nav|form|button|select|textarea|script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\/?astro-island\b[^>]*>/gi, "")
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/\b(?:href|src)="\/(?!\/)/gi, (match) => match.replace('"/', `"${site.origin}/`));
  const body = converter.translate(content).trim();
  if (!body) throw new Error(`No Markdown content for ${relative}`);
  const description = metadata(html, "description");
  const frontmatter = [
    "---",
    `title: ${JSON.stringify(converter.translate(title).trim())}`,
    ...(description ? [`description: ${JSON.stringify(description)}`] : []),
    `source: ${JSON.stringify(canonical)}`,
    "---",
  ];
  const output = path.join(dist, "agent-markdown", relative.replace(/\.html$/, ".md"));
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, `${frontmatter.join("\n")}\n\n${body}\n`);
  count += 1;
}

if (count < 50) throw new Error(`Only ${count} Markdown pages were generated`);
console.log(`Generated ${count} Markdown pages from static HTML.`);
