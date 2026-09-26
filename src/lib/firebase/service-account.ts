import { readFileSync } from "node:fs";

// Two ways in, on purpose. A container app reads the key out of Key Vault and
// gets it as a value, so no key file exists on any server. Local development
// keeps a file on disk, which is easier to point at a different project.
//
// The environment is taken as an argument rather than read from process.env, so
// a test can prove each branch without setting and unsetting global state. It is
// typed as a plain string map rather than NodeJS.ProcessEnv because that type
// requires NODE_ENV, which would make every test call site a type error that
// `next build` does not check and only `tsc --noEmit` catches.
export function loadServiceAccount(
  env: Record<string, string | undefined>,
): Record<string, unknown> {
  const inline = (env.FIREBASE_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (inline.length > 0) {
    try {
      return JSON.parse(inline) as Record<string, unknown>;
    } catch (err) {
      throw new Error(
        `FIREBASE_SERVICE_ACCOUNT_JSON is set but is not valid JSON: ${(err as Error).message}`,
      );
    }
  }

  const path = (env.FIREBASE_SERVICE_ACCOUNT_PATH ?? "").trim();
  if (path.length === 0) {
    throw new Error(
      "No Firebase service account. Set FIREBASE_SERVICE_ACCOUNT_JSON to the key " +
        "itself, or FIREBASE_SERVICE_ACCOUNT_PATH to a file holding it.",
    );
  }

  const raw = readFileSync(path, "utf-8");
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`${path} is not valid JSON: ${(err as Error).message}`);
  }
}
