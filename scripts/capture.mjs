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
  },
  next: {
    base: "http://localhost:3001",
    dir: join(ROOT, "reference", "next"),
  },
};

const VIEWPORT = { width: 1280, height: 800 };

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function shot(page, dir, name) {
  const path = join(dir, `${name}.png`);
  await page.screenshot({ path, fullPage: true });
  console.log(`  → ${name}.png`);
}

async function capture(site, label) {
  const { base, dir } = TARGETS[site];
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();

  // Disable animations where possible
  await page.addInitScript(() => {
    window.matchMedia = (q) => ({
      matches: q.includes("reduce"),
      media: q,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
      onchange: null,
    });
  });

  console.log(`\n=== ${label} (${base}) ===`);

  // 1. Login landing (wait longer for Firestore data to load)
  try {
    await page.goto(`${base}/login`, { waitUntil: "load", timeout: 30000 });
    await sleep(5000);
    await shot(page, dir, "01-login-landing");
  } catch (e) {
    console.error("  ! /login failed:", e.message);
  }

  // 2. Click "Explore Ugandan Talent" to reach finder auth
  try {
    const btn = page.getByRole("button", { name: /Explore Ugandan Talent/i });
    if (await btn.count()) {
      await btn.first().click();
      await sleep(600);
      await shot(page, dir, "02-login-finder");
    }
  } catch (e) {
    console.error("  ! finder view failed:", e.message);
  }

  // 3. Toggle to signup
  try {
    const signup = page.getByRole("button", { name: /^Sign up$/i });
    if (await signup.count()) {
      await signup.first().click();
      await sleep(400);
      await shot(page, dir, "03-login-signup");
    }
  } catch (e) {
    console.error("  ! signup toggle failed:", e.message);
  }

  // 4. Back to landing, click "Creators this way"
  try {
    await page.goto(`${base}/login`, { waitUntil: "load" });
    await sleep(1200);
    const creators = page.getByRole("button", { name: /Creators this way/i });
    if (await creators.count()) {
      await creators.first().click();
      await sleep(600);
      await shot(page, dir, "04-login-creator");
    }
  } catch (e) {
    console.error("  ! creator view failed:", e.message);
  }

  // 5. Browse as Guest → directory
  try {
    await page.goto(`${base}/login`, { waitUntil: "load" });
    await sleep(1200);
    const explore = page.getByRole("button", { name: /Explore Ugandan Talent/i });
    if (await explore.count()) {
      await explore.first().click();
      await sleep(400);
    }
    const guest = page.getByRole("button", { name: /Browse as Guest/i });
    if (await guest.count()) {
      await guest.first().click();
      await sleep(2000);
      await shot(page, dir, "05-directory");
    }
  } catch (e) {
    console.error("  ! directory failed:", e.message);
  }

  // 6. /apply
  try {
    await page.goto(`${base}/apply`, { waitUntil: "load" });
    await sleep(1500);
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
