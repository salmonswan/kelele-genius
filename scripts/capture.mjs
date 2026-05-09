import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  mintAuthForUid,
  getUserRecord,
  setNextSession,
  injectFirebaseAuth,
  FIREBASE_API_KEY,
} from "./auth-helper.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const TARGETS = {
  flutter: {
    base: "https://genius.kelelecollective.org",
    dir: join(ROOT, "reference", "flutter"),
    isFlutter: true,
  },
  next: {
    base: process.env.NEXT_BASE ?? "https://kelele.zen314.com",
    dir: join(ROOT, "reference", "next"),
    isFlutter: false,
  },
};

const VIEWPORT = { width: 1280, height: 800 };

async function loadTestUsers() {
  const path = join(__dirname, ".test-users.json");
  return JSON.parse(await readFile(path, "utf-8"));
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function shot(page, dir, name) {
  const path = join(dir, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`  → ${name}.png`);
}

async function activateFlutterSemantics(page) {
  await page.keyboard.press("Tab");
  try {
    await page.waitForSelector("flt-semantics, [role='button']", {
      state: "attached",
      timeout: 3000,
    });
  } catch {}
}

// Best-effort dismissal of Flutter's first-visit guide modal.
// Flutter's showDialog has barrierDismissible: true — pressing Escape
// closes the dialog. The fallback outside-click is risky when other
// route-pushed overlays (profile) share the same dismiss pattern.
async function dismissFlutterGuideModal(page, { allowOutsideClick = true } = {}) {
  try {
    await page.keyboard.press("Escape");
    await sleep(500);
    if (allowOutsideClick) {
      await page.mouse.click(20, 20);
      await sleep(500);
    }
  } catch {}
}

// Same on Next: the GuideWizard auto-opens on first visit. Dismiss it
// before capture so the underlying screen is visible.
async function dismissNextGuideModal(page) {
  try {
    // Radix Dialog uses Escape key for close.
    await page.keyboard.press("Escape");
    await sleep(300);
  } catch {}
}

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

// Authenticate the page for a given role. After this returns, navigations
// within the same context will be authed.
async function authenticate(page, site, role, testUsers) {
  const userInfo = testUsers[role];
  if (!userInfo) throw new Error(`No test user for role "${role}"`);
  const auth = await mintAuthForUid(userInfo.uid);
  const userRecord = await getUserRecord(userInfo.uid);
  const { base, isFlutter } = TARGETS[site];

  // Land on origin so IndexedDB / cookies are same-origin.
  await page.goto(`${base}/login`, { waitUntil: "load", timeout: 30000 });
  await sleep(isFlutter ? 4000 : 1500);

  // Both Flutter web and Next render auth state from the JS SDK's IndexedDB.
  await injectFirebaseAuth(page, {
    uid: userInfo.uid,
    email: userInfo.email,
    displayName: userRecord.displayName ?? userInfo.email,
    idToken: auth.idToken,
    refreshToken: auth.refreshToken,
    expiresIn: auth.expiresIn,
    apiKey: FIREBASE_API_KEY,
  });

  // Next also gates some server endpoints by session cookie; harmless on
  // Flutter (different origin) so we only call this on the Next side.
  if (!isFlutter) {
    try {
      await setNextSession(page, auth.idToken, base);
    } catch (e) {
      console.warn("    ! setNextSession failed (non-fatal):", e.message);
    }
  }
}

async function capturePublic(site, page, dir, isFlutter, base) {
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
    if (await clickByText(page, "Explore Ugandan Talent")) {
      await sleep(800);
      await shot(page, dir, "02-login-finder");
    }
  } catch (e) {
    console.error("  ! finder view failed:", e.message);
  }

  // 3. Signup toggle
  try {
    if (await clickByText(page, "Sign up", { optional: true })) {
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
    if (await clickByText(page, "Creators this way")) {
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
    if (await clickByText(page, "Browse as Guest")) {
      await sleep(2500);
      await shot(page, dir, "05-directory");
    }
  } catch (e) {
    console.error("  ! directory failed:", e.message);
  }

  // 6. /apply (Next only — Flutter falls back to login)
  try {
    await page.goto(`${base}/apply`, { waitUntil: "load" });
    await sleep(isFlutter ? 4000 : 2000);
    await shot(page, dir, "06-apply-step0");
  } catch (e) {
    console.error("  ! apply failed:", e.message);
  }
}

// Capture the profile-as-modal overlay. Both apps render profile as an
// overlay on top of the directory; navigating directly to the URL on
// Flutter shows the directory + onboarding modal blocking the profile.
// To get a meaningful capture, land on /, dismiss the onboarding modal,
// then click into the target creator's card so the profile overlay
// renders on top of the directory.
async function captureProfileOverlay(page, base, isFlutter, uid, dir, name) {
  await page.goto(`${base}/`, { waitUntil: "load", timeout: 30000 });
  await sleep(isFlutter ? 5000 : 2500);

  if (isFlutter) await dismissFlutterGuideModal(page);
  else await dismissNextGuideModal(page);

  // Click into the target creator's card. On Next, the card is an <a>
  // with href /profile/<uid>. On Flutter, semantics are unreliable —
  // best-effort by tab-walking is too flaky, so for Flutter we fall
  // back to direct navigation.
  if (isFlutter) {
    await page.goto(`${base}/profile/${uid}`, { waitUntil: "load" });
    await sleep(5000);
    await activateFlutterSemantics(page);
    // Note: we do not dismiss the guide modal here — both Escape and
    // outside-click also pop the profile overlay route. Capture lands
    // with modal-on-modal; pixel-diff will be lower as a result.
  } else {
    const link = page.locator(`a[href="/profile/${uid}"]`).first();
    if (await link.count().catch(() => 0)) {
      await link.click({ timeout: 5000 });
      await sleep(2500);
    } else {
      // Card not visible (creator filtered out / not loaded). Fall back.
      await page.goto(`${base}/profile/${uid}`, { waitUntil: "load" });
      await sleep(2500);
    }
  }

  await shot(page, dir, name);
}

async function captureAuthed(site, browser, dir, base, isFlutter, testUsers) {
  // Each role gets a fresh context — clean cookies/storage between roles.
  const roleScreens = [
    {
      role: "finder",
      shots: [
        { name: "07-home-finder", path: "/" },
        { name: "10-dashboard-finder", path: "/dashboard", nextOnly: true },
      ],
    },
    {
      role: "creative",
      shots: [
        { name: "08-home-creative", path: "/" },
        { name: "11-dashboard-creative", path: "/dashboard", nextOnly: true },
        // Profile is shown as a modal overlay on top of the directory on
        // both apps (Flutter uses opaque:false; Next uses intercepting
        // routes). Capture by navigating to / and clicking into the
        // profile card so the overlay triggers.
        {
          name: "13-profile-creative",
          clickIntoProfile: testUsers.creative.uid,
        },
      ],
    },
    {
      role: "admin",
      shots: [
        { name: "09-home-admin", path: "/" },
        { name: "12-admin-page", path: "/admin", nextOnly: true },
      ],
    },
  ];

  for (const group of roleScreens) {
    if (!testUsers[group.role]) {
      console.log(`  · skipping ${group.role} (no test user)`);
      continue;
    }
    const ctx = await browser.newContext({
      viewport: VIEWPORT,
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    try {
      console.log(`  · authenticating as ${group.role}…`);
      await authenticate(page, site, group.role, testUsers);

      for (const s of group.shots) {
        if (s.nextOnly && isFlutter) {
          // Skip — Flutter doesn't have this route. The diff script will
          // report missing-flutter for these.
          continue;
        }
        try {
          if (s.clickIntoProfile) {
            await captureProfileOverlay(
              page,
              base,
              isFlutter,
              s.clickIntoProfile,
              dir,
              s.name,
            );
          } else {
            await page.goto(`${base}${s.path}`, {
              waitUntil: "load",
              timeout: 30000,
            });
            await sleep(isFlutter ? 5000 : 2500);
            if (isFlutter) await activateFlutterSemantics(page);
            // Home shots show the first-visit guide modal on both apps.
            // Dismiss it so we compare the underlying directory layout
            // rather than overlapping modal pixels.
            if (s.path === "/") {
              if (isFlutter) await dismissFlutterGuideModal(page);
              else await dismissNextGuideModal(page);
              await sleep(500);
            }
            await shot(page, dir, s.name);
          }
        } catch (e) {
          console.error(`  ! ${s.name} failed:`, e.message);
        }
      }
    } finally {
      await ctx.close();
    }
  }
}

async function capture(site, label, testUsers) {
  const { base, dir, isFlutter } = TARGETS[site];
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch();

  console.log(`\n=== ${label} (${base}) ===`);

  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();

  try {
    await capturePublic(site, page, dir, isFlutter, base);
  } finally {
    await ctx.close();
  }

  await captureAuthed(site, browser, dir, base, isFlutter, testUsers);

  await browser.close();
}

const target = process.argv[2];
const testUsers = await loadTestUsers();

if (target === "flutter") {
  await capture("flutter", "FLUTTER", testUsers);
} else if (target === "next") {
  await capture("next", "NEXT", testUsers);
} else {
  await capture("flutter", "FLUTTER", testUsers);
  await capture("next", "NEXT", testUsers);
}
console.log("\n✓ Done");
