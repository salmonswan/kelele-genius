import { describe, expect, it } from "vitest";
import { inviteSource } from "./source";

const SECRET = "test-only-current-value";
const OLD = "test-only-previous-value";
const FD = { NODE_ENV: "production", INVITE_SOURCE: "front-door", FRONT_DOOR_ORIGIN_SECRET: SECRET };

function request(headers: Record<string, string> = {}): Request {
  return new Request("https://genius.kelelecollective.org/api/invites/check", {
    method: "POST",
    headers,
  });
}

describe("inviteSource, front-door", () => {
  it("accepts the right secret and reads the address Front Door saw", () => {
    const req = request({ "x-origin-secret": SECRET, "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  // The case the proof exists for: somebody found the container app's own
  // address and is calling it directly.
  it("answers 404 with no secret header", () => {
    const got = inviteSource(request({ "x-azure-socketip": "203.0.113.7" }), FD);
    expect(got).toMatchObject({ ok: false, status: 404 });
  });

  it("answers 404 for a wrong secret", () => {
    const req = request({ "x-origin-secret": "guess", "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
  });

  // The Front Door id is public. It used to be the whole proof.
  it("does not accept the Front Door id in place of the secret", () => {
    const req = request({
      "x-azure-fdid": "8f1b9d2e-0c44-4a77-9a3e-6b5f1d8c2a10",
      "x-azure-socketip": "203.0.113.7",
    });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
  });

  it("accepts the previous secret while one is set", () => {
    const req = request({ "x-origin-secret": OLD, "x-azure-socketip": "203.0.113.7" });
    expect(inviteSource(req, FD)).toMatchObject({ ok: false, status: 404 });
    expect(inviteSource(req, { ...FD, FRONT_DOOR_ORIGIN_SECRET_PREVIOUS: OLD })).toEqual({
      ok: true,
      address: "203.0.113.7",
    });
  });

  it("does not treat an empty previous secret as a match for an empty header", () => {
    const got = inviteSource(request({ "x-azure-socketip": "203.0.113.7" }), {
      ...FD,
      FRONT_DOOR_ORIGIN_SECRET_PREVIOUS: "  ",
    });
    expect(got).toMatchObject({ ok: false, status: 404 });
  });

  it("answers 503 when the mode is front-door and no secret is configured", () => {
    const env = { NODE_ENV: "production", INVITE_SOURCE: "front-door" };
    expect(inviteSource(request({ "x-origin-secret": "" }), env)).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("answers 503 when Front Door sent no usable address", () => {
    expect(inviteSource(request({ "x-origin-secret": SECRET }), FD)).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("ignores X-Forwarded-For, which the caller controls", () => {
    const req = request({
      "x-origin-secret": SECRET,
      "x-azure-socketip": "203.0.113.7",
      "x-forwarded-for": "198.51.100.2",
    });
    expect(inviteSource(req, FD)).toEqual({ ok: true, address: "203.0.113.7" });
  });
});

describe("inviteSource, ingress", () => {
  const env = { NODE_ENV: "production", INVITE_SOURCE: "ingress" };

  // Container Apps adds the real caller at the end. Everything before it is
  // whatever the caller chose to send.
  it("uses only the last forwarded address", () => {
    const req = request({ "x-forwarded-for": "198.51.100.2, 203.0.113.7" });
    expect(inviteSource(req, env)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  it("ignores X-Azure-SocketIP, which no Front Door sets here", () => {
    const req = request({ "x-forwarded-for": "203.0.113.7", "x-azure-socketip": "198.51.100.2" });
    expect(inviteSource(req, env)).toEqual({ ok: true, address: "203.0.113.7" });
  });

  it("answers 503 with no forwarded address", () => {
    expect(inviteSource(request(), env)).toMatchObject({ ok: false, status: 503 });
  });
});

describe("inviteSource, not configured", () => {
  it("uses one fixed key in local development", () => {
    expect(inviteSource(request(), { NODE_ENV: "development" })).toEqual({
      ok: true,
      address: "local",
    });
  });

  // A deployed server that forgot the setting must not open the routes.
  it("answers 503 on a deployed server with the setting missing", () => {
    expect(inviteSource(request(), { NODE_ENV: "production" })).toMatchObject({
      ok: false,
      status: 503,
    });
    expect(inviteSource(request(), { NODE_ENV: "production", INVITE_SOURCE: " " })).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("answers 503 for a value it does not know, everywhere", () => {
    expect(inviteSource(request(), { NODE_ENV: "development", INVITE_SOURCE: "frontdoor" })).toMatchObject({
      ok: false,
      status: 503,
    });
  });

  it("never puts a secret in the reason it gives", () => {
    const req = request({ "x-origin-secret": "guess" });
    const got = inviteSource(req, FD);
    expect(JSON.stringify(got)).not.toContain(SECRET);
    expect(JSON.stringify(got)).not.toContain("guess");
  });
});
