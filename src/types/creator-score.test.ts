import { describe, expect, it } from "vitest";
import { emptyScore, scoreFromFirestore } from "./creator-score";

describe("a sheet handed over for a decision", () => {
  it("starts out not ready", () => {
    const s = emptyScore("uid-1", "Peer Reviewer");
    expect(s.ready).toBe(false);
    expect(s.readyAt).toBe("");
  });

  it("reads a sheet that was marked ready", () => {
    const s = scoreFromFirestore("uid-1", {
      reviewerName: "Peer Reviewer",
      ready: true,
      readyAt: "2026-09-20",
    });
    expect(s.ready).toBe(true);
    expect(s.readyAt).toBe("2026-09-20");
  });

  it("treats an older sheet with no flag as not ready", () => {
    const s = scoreFromFirestore("uid-1", { reviewerName: "Peer Reviewer" });
    expect(s.ready).toBe(false);
    expect(s.readyAt).toBe("");
  });

  it("only the value true counts as ready", () => {
    expect(scoreFromFirestore("uid-1", { ready: "yes" }).ready).toBe(false);
    expect(scoreFromFirestore("uid-1", { ready: 1 }).ready).toBe(false);
  });

  it("drops a date that is not text", () => {
    expect(scoreFromFirestore("uid-1", { ready: true, readyAt: 20260920 }).readyAt).toBe("");
  });
});
