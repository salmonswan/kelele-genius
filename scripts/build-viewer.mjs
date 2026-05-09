// Builds reference/index.html — a side-by-side viewer showing every
// captured pair (flutter | next | diff) plus the pixel-match score.
//
// Usage: node scripts/build-viewer.mjs
// Then: open reference/index.html in a browser.
//
// Re-runs the diff in-memory using the same threshold as scripts/diff.mjs
// so the report is consistent.

import { readFile, writeFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const REF = join(ROOT, "reference");
const FLUTTER = join(REF, "flutter");
const NEXT = join(REF, "next");
const DIFF = join(REF, "diff");
const THRESHOLD = 0.1;

async function loadPng(path) {
  return PNG.sync.read(await readFile(path));
}

async function pairResult(name) {
  const fPath = join(FLUTTER, `${name}.png`);
  const nPath = join(NEXT, `${name}.png`);
  let f, n;
  try {
    f = await loadPng(fPath);
  } catch {
    return { name, status: "missing-flutter" };
  }
  try {
    n = await loadPng(nPath);
  } catch {
    return { name, status: "missing-next" };
  }
  if (f.width !== n.width || f.height !== n.height) {
    return { name, status: "dim-mismatch" };
  }
  const numDiff = pixelmatch(
    f.data,
    n.data,
    null,
    f.width,
    f.height,
    { threshold: THRESHOLD, includeAA: false },
  );
  const total = f.width * f.height;
  return {
    name,
    status: "ok",
    ratio: 1 - numDiff / total,
    diffPx: numDiff,
    totalPx: total,
  };
}

function verdict(ratio) {
  if (ratio >= 0.95) return { label: "match", color: "#16a34a" };
  if (ratio >= 0.85) return { label: "close", color: "#65a30d" };
  if (ratio >= 0.5) return { label: "minor-diff", color: "#ca8a04" };
  return { label: "major-diff", color: "#dc2626" };
}

function pageHtml(rows, summary) {
  const rowsHtml = rows
    .map((r) => {
      const score =
        r.status === "ok"
          ? `${(r.ratio * 100).toFixed(1)}%`
          : r.status;
      const v = r.status === "ok" ? verdict(r.ratio) : null;
      const badge = v
        ? `<span class="badge" style="background:${v.color}">${v.label}</span>`
        : `<span class="badge skipped">${r.status}</span>`;
      const flutterImg =
        r.status === "missing-flutter"
          ? `<div class="missing">no flutter capture</div>`
          : `<img src="flutter/${r.name}.png" alt="flutter ${r.name}" loading="lazy">`;
      const nextImg =
        r.status === "missing-next"
          ? `<div class="missing">no next capture</div>`
          : `<img src="next/${r.name}.png" alt="next ${r.name}" loading="lazy">`;
      const diffImg =
        r.status === "ok"
          ? `<img src="diff/${r.name}.png" alt="diff ${r.name}" loading="lazy">`
          : `<div class="missing">n/a</div>`;
      return `
        <section class="row" id="${r.name}">
          <header>
            <h2>${r.name}</h2>
            <div class="meta">
              <span class="score">${score}</span>
              ${badge}
              ${
                r.status === "ok"
                  ? `<span class="px">${r.diffPx.toLocaleString()} px diff</span>`
                  : ""
              }
            </div>
          </header>
          <div class="cols">
            <figure><figcaption>Flutter</figcaption>${flutterImg}</figure>
            <figure><figcaption>Next</figcaption>${nextImg}</figure>
            <figure><figcaption>Diff</figcaption>${diffImg}</figure>
          </div>
        </section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Kelele — Flutter vs Next visual audit</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    background: #f5f5f7;
    color: #1a1a2e;
  }
  header.page {
    position: sticky;
    top: 0;
    z-index: 10;
    background: white;
    border-bottom: 1px solid #e5e5e9;
    padding: 16px 32px;
  }
  header.page h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }
  header.page p { margin: 4px 0 0; font-size: 13px; color: #6b6b75; }
  .summary { padding: 16px 32px; font-size: 13px; color: #1a1a2e; }
  .summary strong { font-weight: 600; }
  main { padding: 8px 32px 64px; }
  .row {
    margin-bottom: 32px;
    background: white;
    border: 1px solid #e5e5e9;
    border-radius: 12px;
    overflow: hidden;
  }
  .row > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid #e5e5e9;
  }
  .row h2 { margin: 0; font-size: 14px; font-family: ui-monospace, monospace; }
  .meta { display: flex; gap: 8px; align-items: center; }
  .score { font-weight: 600; font-size: 14px; }
  .badge {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: white;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .badge.skipped { background: #9ca3af; }
  .px { font-size: 12px; color: #6b6b75; font-family: ui-monospace, monospace; }
  .cols {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 1px;
    background: #e5e5e9;
  }
  figure { margin: 0; background: white; padding: 8px; }
  figcaption {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #6b6b75;
    margin-bottom: 6px;
    font-weight: 600;
  }
  figure img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 4px;
    background: #f5f5f7;
  }
  .missing {
    display: grid;
    place-items: center;
    aspect-ratio: 1280 / 800;
    background: #f5f5f7;
    color: #9ca3af;
    border-radius: 4px;
    font-size: 13px;
  }
  nav.toc {
    padding: 0 32px 16px;
    font-size: 13px;
  }
  nav.toc a {
    display: inline-block;
    margin-right: 12px;
    padding: 2px 8px;
    border-radius: 4px;
    color: #1a1a2e;
    text-decoration: none;
    background: white;
    border: 1px solid #e5e5e9;
  }
  nav.toc a:hover { background: #fff5f8; border-color: #f7a8c2; }
</style>
</head>
<body>
<header class="page">
  <h1>Kelele · Flutter vs Next visual audit</h1>
  <p>${summary}</p>
</header>
<nav class="toc">${rows.map((r) => `<a href="#${r.name}">${r.name}</a>`).join("")}</nav>
<main>
${rowsHtml}
</main>
</body>
</html>`;
}

async function main() {
  const fFiles = (await readdir(FLUTTER).catch(() => []))
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.replace(/\.png$/, ""));
  const nFiles = (await readdir(NEXT).catch(() => []))
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.replace(/\.png$/, ""));
  const all = Array.from(new Set([...fFiles, ...nFiles])).sort();

  const rows = [];
  for (const name of all) rows.push(await pairResult(name));

  const ok = rows.filter((r) => r.status === "ok");
  const avg = ok.length
    ? (ok.reduce((a, r) => a + r.ratio, 0) / ok.length) * 100
    : 0;
  const summary =
    `<strong>${ok.length}</strong> diffable · ` +
    `<strong>${(avg).toFixed(1)}%</strong> avg pixel-match · ` +
    `${rows.length - ok.length} skipped (Flutter route missing or capture failed)`;

  const html = pageHtml(rows, summary);
  const out = join(REF, "index.html");
  await writeFile(out, html);
  console.log(`Wrote ${out}`);
  console.log(`Open: file://${out}`);
}

await main();
