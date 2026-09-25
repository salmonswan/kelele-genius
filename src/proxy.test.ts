import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { SESSION_COOKIE, SIGNED_OUT_PARAM } from "@/lib/auth/session-cookie";

const ORIGIN = "https://genius.example";

function request(path: string, opts: { cookie?: boolean } = {}) {
  const req = new NextRequest(new URL(path, ORIGIN));
  if (opts.cookie) req.cookies.set(SESSION_COOKIE, "stale-value");
  return req;
}

// Whether the response tells the browser to throw the session cookie away.
function clearsCookie(res: Response): boolean {
  const header = res.headers.get("set-cookie") ?? "";
  return (
    header.includes(`${SESSION_COOKIE}=`) &&
    (header.includes("Max-Age=0") || header.includes("Expires=Thu, 01 Jan 1970"))
  );
}

describe("a cookie that outlived the browser's sign-in", () => {
  it("drops the cookie and lets the login screen render", () => {
    const res = proxy(request(`/login?${SIGNED_OUT_PARAM}=1`, { cookie: true }));

    // No redirect at all is the point: a redirect is what the two halves were
    // throwing back and forth.
    expect(res.headers.get("location")).toBeNull();
    expect(clearsCookie(res)).toBe(true);
  });

  it("does the same on the signup screen", () => {
    const res = proxy(request(`/signup?${SIGNED_OUT_PARAM}=1`, { cookie: true }));

    expect(res.headers.get("location")).toBeNull();
    expect(clearsCookie(res)).toBe(true);
  });

  it("still renders the login screen if the cookie refuses to go away", () => {
    // Second pass, the browser having ignored the deletion. The answer has to
    // be the same one, or the loop is back.
    const res = proxy(
      request(`/login?${SIGNED_OUT_PARAM}=1&next=%2Fdashboard`, { cookie: true }),
    );

    expect(res.headers.get("location")).toBeNull();
  });
});

// The half that is never written: the marker must not disturb anyone whose
// sign-in is fine, and a login screen reached the ordinary way must still
// behave the way it did before.
describe("ordinary use is untouched", () => {
  it("still sends a signed-in person away from the login screen", () => {
    const res = proxy(request("/login?next=%2Fdashboard", { cookie: true }));
    const location = new URL(res.headers.get("location") ?? "", ORIGIN);

    expect(location.pathname).toBe("/dashboard");
    expect(clearsCookie(res)).toBe(false);
  });

  it("lets the login screen render when there is no cookie to drop", () => {
    const res = proxy(request(`/login?${SIGNED_OUT_PARAM}=1`));

    expect(res.headers.get("location")).toBeNull();
    expect(clearsCookie(res)).toBe(false);
  });

  it("still sends a signed-out person out of the dashboard", () => {
    const res = proxy(request("/dashboard"));

    expect(new URL(res.headers.get("location") ?? "", ORIGIN).pathname).toBe("/login");
  });

  it("leaves a signed-in person on the dashboard alone", () => {
    const res = proxy(request("/dashboard", { cookie: true }));

    expect(res.headers.get("location")).toBeNull();
    expect(clearsCookie(res)).toBe(false);
  });

  it("leaves a public profile alone either way", () => {
    expect(proxy(request("/profile/abc")).headers.get("location")).toBeNull();
    expect(
      proxy(request("/profile/abc", { cookie: true })).headers.get("location"),
    ).toBeNull();
  });
});

// On Contabo the nginx vhost kept staging out of search results. Azure
// container apps have nothing in front of the app, so the header comes from
// here now, and these two prove it on a real proxy response rather than on the
// helper in isolation.
describe("keeping staging out of search results", () => {
  const HEADER = "x-robots-tag";

  it("marks an ordinary page when NOINDEX is on", () => {
    process.env.NOINDEX = "true";
    try {
      expect(proxy(request("/about")).headers.get(HEADER)).toBe(
        "noindex, nofollow, noarchive",
      );
    } finally {
      delete process.env.NOINDEX;
    }
  });

  // A redirect is the branch a new rule is most likely to forget, and a
  // crawler follows one.
  it("marks a redirect too", () => {
    process.env.NOINDEX = "true";
    try {
      const res = proxy(request("/dashboard"));
      expect(res.headers.get("location")).toContain("/login");
      expect(res.headers.get(HEADER)).toBe("noindex, nofollow, noarchive");
    } finally {
      delete process.env.NOINDEX;
    }
  });

  // The half that would take the real site out of search results.
  it("leaves the header off when NOINDEX is unset", () => {
    expect(proxy(request("/about")).headers.get(HEADER)).toBeNull();
    expect(proxy(request("/dashboard")).headers.get(HEADER)).toBeNull();
  });
});
