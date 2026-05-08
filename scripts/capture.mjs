import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const TARGETS = {
  flutter: {
    base: "https://genius.kelelecollective.org",
    dir: join(ROOT, "reference", "flutter"),
    isFlutter: true,
  },
  next: {
    base: "http://localhost:3001",
    dir: join(ROOT, "reference", "next"),
    isFlutter: false,
  },
};

const VIEWPORT = { width: 1280, height: 800 };

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function shot(page, dir, name) {
  const path = join(dir, `${name}.png`);
  // Viewport-only so dimensions match across runs (required for pixel diff)
  await page.screenshot({ path, fullPage: false });
  console.log(`  → ${name}.png`);
}

// Flutter web with CanvasKit doesn't expose DOM buttons by default.
// Pressing Tab triggers Flutter to build the semantics tree as real DOM nodes.
async function activateFlutterSemantics(page) {
  await page.keyboard.press("Tab");
  try {
    await page.waitForSelector("flt-semantics, [role='button']", {
      state: "attached",
      timeout: 3000,
    });
  } catch {
    // Fall back: coordinate clicks will be used by callers
  }
}

// Click a button by visible text. Works on Next (real DOM) directly.
// On Flutter, requires semantics to be active.
async function clickByText(page, text, opts = {}) {
  const re = new RegExp(text, "i");
  const candidates = [
    page.getByRole("button", { name: re }),
    page.locator(`text=${text}`),
    page.locator(`[aria-label*='${text}' i]`),
  ];
  for (const loc of candidates) {
    const count = await loc.count().catch(() => 0);
    if (count > 0) {
      const clicked = await loc
        .first()
        .click({ timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (clicked) return true;
    }
  }
  if (opts.optional) return false;
  console.warn(`    ! could not click "${text}"`);
  return false;
}

async function capture(site, label) {
  const { base, dir, isFlutter } = TARGETS[site];
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();

  console.log(`\n=== ${label} (${base}) ===`);

  // 1. Login landing
  try {
    await page.goto(`${base}/login`, { waitUntil: "load", timeout: 30000 });
    await sleep(isFlutter ? 6000 : 3500);
    if (isFlutter) await activateFlutterSemantics(page);
    await shot(page, dir, "01-login-landing");
  } catch (e) {
    console.error("  ! /login failed:", e.message);
  }

  // 2. Finder view
  try {
    if (isFlutter) await activateFlutterSemantics(page);
    const ok = await clickByText(page, "Explore Ugandan Talent");
    if (ok) {
      await sleep(800);
      await shot(page, dir, "02-login-finder");
    }
  } catch (e) {
    console.error("  ! finder view failed:", e.message);
  }

  // 3. Signup toggle
  try {
    const ok = await clickByText(page, "Sign up", { optional: true });
    if (ok) {
      await sleep(500);
      await shot(page, dir, "03-login-signup");
    }
  } catch (e) {
    console.error("  ! signup toggle failed:", e.message);
  }

  // 4. Creator view
  try {
    await page.goto(`${base}/login`, { waitUntil: "load" });
    await sleep(isFlutter ? 4000 : 1500);
    if (isFlutter) await activateFlutterSemantics(page);
    const ok = await clickByText(page, "Creators this way");
    if (ok) {
      await sleep(800);
      await shot(page, dir, "04-login-creator");
    }
  } catch (e) {
    console.error("  ! creator view failed:", e.message);
  }

  // 5. Directory (browse as guest)
  try {
    await page.goto(`${base}/login`, { waitUntil: "load" });
    await sleep(isFlutter ? 4000 : 1500);
    if (isFlutter) await activateFlutterSemantics(page);
    await clickByText(page, "Explore Ugandan Talent", { optional: true });
    await sleep(500);
    if (isFlutter) await activateFlutterSemantics(page);
    const ok = await clickByText(page, "Browse as Guest");
    if (ok) {
      await sleep(2500);
      await shot(page, dir, "05-directory");
    }
  } catch (e) {
    console.error("  ! directory failed:", e.message);
  }

  // 6. /apply
  try {
    await page.goto(`${base}/apply`, { waitUntil: "load" });
    await sleep(isFlutter ? 4000 : 2000);
    await shot(page, dir, "06-apply-step0");
  } catch (e) {
    console.error("  ! apply failed:", e.message);
  }

  await browser.close();
}

const target = process.argv[2];
if (target === "flutter") {
  await capture("flutter", "FLUTTER");
} else if (target === "next") {
  await capture("next", "NEXT");
} else {
  await capture("flutter", "FLUTTER");
  await capture("next", "NEXT");
}
console.log("\n✓ Done");
