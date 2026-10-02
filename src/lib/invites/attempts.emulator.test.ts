import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { admitAttempt } from "./attempts";

const T0 = 1_800_000_000_000;
let app: App;
let db: Firestore;

beforeAll(() => {
  // Without this the Admin SDK would look for real credentials and a real
  // project. Refuse outright rather than find one.
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("No emulator. Run this with: npm run test:emulator");
  }
  app = initializeApp({ projectId: "demo-genius" }, `attempts-${randomUUID()}`);
  db = getFirestore(app);
});

afterAll(async () => {
  await deleteApp(app);
});

describe("admitAttempt", () => {
  it("lets in five and refuses the sixth", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) {
      expect(await admitAttempt(db, key, T0 + i)).toEqual({ admitted: true, count: i + 1 });
    }
    expect(await admitAttempt(db, key, T0 + 5)).toEqual({
      admitted: false,
      count: 5,
      retryAfterSeconds: 60,
    });
  });

  // The whole reason the count lives in a transaction. Twenty tries landing
  // together must not each read "four so far" and all walk in.
  it("never lets in more than five when twenty arrive at once", async () => {
    const key = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) => admitAttempt(db, key, T0 + i)),
    );
    const admitted = results.filter((r) => r.status === "fulfilled" && r.value.admitted).length;
    expect(admitted).toBeGreaterThanOrEqual(1);
    expect(admitted).toBeLessThanOrEqual(5);

    const stored = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(stored?.hits).toHaveLength(admitted);

    // Top up one at a time. The total let in must stop at exactly five.
    let total = admitted;
    for (let i = 0; i < 10; i++) {
      if ((await admitAttempt(db, key, T0 + 100 + i)).admitted) total++;
    }
    expect(total).toBe(5);
    // The emulator retries contended transactions with backoff, so twenty at
    // once can take longer than the default five seconds.
  }, 30_000);

  it("keeps two addresses apart", async () => {
    const a = randomUUID();
    const b = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, a, T0 + i);
    expect((await admitAttempt(db, a, T0 + 10)).admitted).toBe(false);
    expect(await admitAttempt(db, b, T0 + 10)).toEqual({ admitted: true, count: 1 });
  });

  it("lets in again once the window has passed", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, key, T0);
    expect((await admitAttempt(db, key, T0 + 59_999)).admitted).toBe(false);
    expect(await admitAttempt(db, key, T0 + 60_000)).toEqual({ admitted: true, count: 1 });
  });

  it("writes nothing for a refused try", async () => {
    const key = randomUUID();
    for (let i = 0; i < 5; i++) await admitAttempt(db, key, T0 + i);
    const before = (await db.collection("inviteAttempts").doc(key).get()).data();
    await admitAttempt(db, key, T0 + 50);
    const after = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(after).toEqual(before);
  });

  it("sets the cleanup time ten minutes after the last try let in", async () => {
    const key = randomUUID();
    await admitAttempt(db, key, T0);
    const stored = (await db.collection("inviteAttempts").doc(key).get()).data();
    expect(stored?.expiresAt.toMillis()).toBe(T0 + 600_000);
  });

  it("treats a damaged document as empty", async () => {
    const key = randomUUID();
    await db.collection("inviteAttempts").doc(key).set({ hits: "not a list" });
    expect(await admitAttempt(db, key, T0)).toEqual({ admitted: true, count: 1 });

    const other = randomUUID();
    await db.collection("inviteAttempts").doc(other).set({ hits: [T0, "x", null, T0 + 1] });
    expect(await admitAttempt(db, other, T0 + 2)).toEqual({ admitted: true, count: 3 });
  });
});
