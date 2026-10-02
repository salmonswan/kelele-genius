import { createHash, timingSafeEqual } from "node:crypto";
import { canonicalAddress } from "./client-key";

// The invite limit is counted per address, so the address has to come from
// something the caller cannot write. Which header that is depends on what
// sits in front of the app, and INVITE_SOURCE says which:
//
//   front-door  Production. Front Door overwrites X-Origin-Secret on every
//               request it forwards, so a matching value proves the request
//               came through it, and X-Azure-SocketIP is then the address
//               Front Door itself saw. The Front Door id is NOT proof: it is
//               public, and anyone calling the container app's own address
//               can send it.
//   ingress     Staging. Nothing sits in front, so Container Apps sees the
//               caller and adds that address to the END of X-Forwarded-For.
//               Only the last value is its own.
//   (unset)     Local development only.
//
// There is no value that means "open". A deployed server with the setting
// missing refuses, because the old guard treated missing as allowed and that
// is how a forgotten line would have removed the limit without a word.
export type InviteSource =
  | { ok: true; address: string }
  | { ok: false; status: 404 | 503; why: string };

// Hashing first makes both sides the same length, which timingSafeEqual
// needs, and keeps the comparison time from depending on the value.
function same(seen: string, expected: string): boolean {
  const a = createHash("sha256").update(seen).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function fromHeader(value: string | null | undefined, name: string): InviteSource {
  const address = canonicalAddress(value);
  if (!address) return { ok: false, status: 503, why: `${name} held no usable address` };
  return { ok: true, address };
}

export function inviteSource(
  req: Request,
  env: Record<string, string | undefined>,
): InviteSource {
  const mode = (env.INVITE_SOURCE ?? "").trim();

  if (mode === "front-door") {
    const current = (env.FRONT_DOOR_ORIGIN_SECRET ?? "").trim();
    if (current.length === 0) {
      return { ok: false, status: 503, why: "INVITE_SOURCE is front-door but FRONT_DOOR_ORIGIN_SECRET is empty" };
    }
    const previous = (env.FRONT_DOOR_ORIGIN_SECRET_PREVIOUS ?? "").trim();
    const seen = req.headers.get("x-origin-secret") ?? "";
    const matches = same(seen, current) || (previous.length > 0 && same(seen, previous));
    if (!matches) return { ok: false, status: 404, why: "no matching origin secret" };
    return fromHeader(req.headers.get("x-azure-socketip"), "X-Azure-SocketIP");
  }

  if (mode === "ingress") {
    const chain = (req.headers.get("x-forwarded-for") ?? "").split(",");
    return fromHeader(chain[chain.length - 1], "X-Forwarded-For");
  }

  if (mode.length === 0 && env.NODE_ENV !== "production") {
    return { ok: true, address: "local" };
  }
  return {
    ok: false,
    status: 503,
    why: mode.length === 0 ? "INVITE_SOURCE is not set" : "INVITE_SOURCE holds a value this app does not know",
  };
}
