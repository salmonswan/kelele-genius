import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadServiceAccount } from "./service-account";

function keyFile(contents: string): string {
  const dir = mkdtempSync(join(tmpdir(), "sa-"));
  const path = join(dir, "sa.json");
  writeFileSync(path, contents);
  return path;
}

describe("loadServiceAccount", () => {
  it("reads the JSON straight out of the environment when it is there", () => {
    const sa = loadServiceAccount({
      FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"kelele-genius"}',
    });
    expect(sa.project_id).toBe("kelele-genius");
  });

  it("reads the file when only a path is set", () => {
    const path = keyFile('{"project_id":"kelele-genius-staging"}');
    const sa = loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_PATH: path });
    expect(sa.project_id).toBe("kelele-genius-staging");
  });

  // A key vault reference that fails to resolve hands the container an empty
  // string rather than nothing at all. Treating that as "set" would make the
  // app parse "" and throw somewhere far away from the cause.
  it("falls back to the path when the JSON variable is blank", () => {
    const path = keyFile('{"project_id":"kelele-genius-staging"}');
    const sa = loadServiceAccount({
      FIREBASE_SERVICE_ACCOUNT_JSON: "   ",
      FIREBASE_SERVICE_ACCOUNT_PATH: path,
    });
    expect(sa.project_id).toBe("kelele-genius-staging");
  });

  it("names both settings when neither is usable", () => {
    expect(() => loadServiceAccount({})).toThrow(
      /FIREBASE_SERVICE_ACCOUNT_JSON[\s\S]*FIREBASE_SERVICE_ACCOUNT_PATH/,
    );
  });

  it("says which setting held the bad JSON", () => {
    expect(() =>
      loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_JSON: "not json" }),
    ).toThrow(/FIREBASE_SERVICE_ACCOUNT_JSON/);
  });

  it("says which file held the bad JSON", () => {
    const path = keyFile("not json");
    expect(() => loadServiceAccount({ FIREBASE_SERVICE_ACCOUNT_PATH: path })).toThrow(
      new RegExp(path),
    );
  });
});
