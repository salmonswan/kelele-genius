import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const FLUTTER = join(ROOT, "reference", "flutter");
const NEXT = join(ROOT, "reference", "next");
const DIFF = join(ROOT, "reference", "diff");

// pixelmatch threshold: 0 = strict, 1 = lenient. 0.1 ignores font-aa noise
// without hiding real differences.
const THRESHOLD = 0.1;

async function loadPng(path) {
  const buf = await readFile(path);
  return PNG.sync.read(buf);
}

function color(label, ratio) {
  const isTty = process.stdout.isTTY;
  if (!isTty) return label;
  if (ratio >= 0.95) return `\x1b[32m${label}\x1b[0m`;
  if (ratio >= 0.85) return `\x1b[33m${label}\x1b[0m`;
  return `\x1b[31m${label}\x1b[0m`;
}

function pad(s, n) {
  return s.length >= n ? s : s + " ".repeat(n - s.length);
}

async function diffPair(name) {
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
    return {
      name,
      status: "dim-mismatch",
      flutter: `${f.width}x${f.height}`,
      next: `${n.width}x${n.height}`,
    };
  }

  const { width, height } = f;
  const diff = new PNG({ width, height });
  const numDiff = pixelmatch(f.data, n.data, diff.data, width, height, {
    threshold: THRESHOLD,
    includeAA: false,
    alpha: 0.4,
    diffColor: [255, 0, 64],
  });

  const total = width * height;
  const ratio = 1 - numDiff / total;

  await writeFile(join(DIFF, `${name}.png`), PNG.sync.write(diff));

  return {
    name,
    status: "ok",
    width,
    height,
    diffPx: numDiff,
    totalPx: total,
    ratio,
  };
}

async function main() {
  await mkdir(DIFF, { recursive: true });

  const fFiles = (await readdir(FLUTTER).catch(() => []))
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.replace(/\.png$/, ""));
  const nFiles = (await readdir(NEXT).catch(() => []))
    .filter((f) => f.endsWith(".png"))
    .map((f) => f.replace(/\.png$/, ""));
  const all = Array.from(new Set([...fFiles, ...nFiles])).sort();

  if (all.length === 0) {
    console.error("No screenshots found. Run capture.mjs first.");
    process.exit(1);
  }

  console.log("\nVisual diff: Flutter vs Next");
  console.log("─".repeat(72));
  console.log(
    `${pad("Screen", 28)} ${pad("Match", 8)} ${pad("Diff px", 12)} Status`,
  );
  console.log("─".repeat(72));

  const results = [];
  for (const name of all) {
    const r = await diffPair(name);
    results.push(r);
    if (r.status === "ok") {
      const pct = (r.ratio * 100).toFixed(2) + "%";
      const diffStr = `${r.diffPx}/${r.totalPx}`;
      const verdict =
        r.ratio >= 0.95
          ? "match"
          : r.ratio >= 0.85
            ? "minor-diff"
            : "major-diff";
      console.log(
        `${pad(r.name, 28)} ${color(pad(pct, 8), r.ratio)} ${pad(diffStr, 12)} ${verdict}`,
      );
    } else {
      console.log(
        `${pad(r.name, 28)} ${pad("—", 8)} ${pad("—", 12)} ${r.status}${r.flutter ? ` (${r.flutter} vs ${r.next})` : ""}`,
      );
    }
  }

  console.log("─".repeat(72));
  const ok = results.filter((r) => r.status === "ok");
  if (ok.length > 0) {
    const avg = ok.reduce((a, r) => a + r.ratio, 0) / ok.length;
    console.log(
      `Avg similarity: ${(avg * 100).toFixed(2)}% over ${ok.length} screen(s)`,
    );
  }
  const missing = results.filter((r) => r.status !== "ok");
  if (missing.length > 0) {
    console.log(
      `Skipped ${missing.length} screen(s): ${missing.map((m) => `${m.name}(${m.status})`).join(", ")}`,
    );
  }
  console.log(`\nDiff PNGs written to ${DIFF}/`);
}

await main();
