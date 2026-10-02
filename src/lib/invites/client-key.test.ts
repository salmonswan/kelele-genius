import { describe, expect, it } from "vitest";
import { attemptKey, canonicalAddress } from "./client-key";

describe("canonicalAddress", () => {
  it("keeps an IPv4 address as it is", () => {
    expect(canonicalAddress("203.0.113.7")).toBe("203.0.113.7");
    expect(canonicalAddress("  203.0.113.7 ")).toBe("203.0.113.7");
  });

  it("drops a port", () => {
    expect(canonicalAddress("203.0.113.7:51544")).toBe("203.0.113.7");
    expect(canonicalAddress("[2001:db8:1:2::9]:443")).toBe("2001:db8:1:2::/64");
  });

  // One home or one phone holds a whole /64 and moves around inside it.
  it("cuts IPv6 to its first 64 bits", () => {
    expect(canonicalAddress("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:DB8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(canonicalAddress("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(canonicalAddress("::1")).toBe("0:0:0:0::/64");
  });

  it("drops an IPv6 zone", () => {
    expect(canonicalAddress("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("turns IPv4 written as IPv6 back into IPv4", () => {
    expect(canonicalAddress("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(canonicalAddress("::ffff:cb00:7107")).toBe("203.0.113.7");
  });

  it("refuses anything that is not an address", () => {
    expect(canonicalAddress(null)).toBeNull();
    expect(canonicalAddress(undefined)).toBeNull();
    expect(canonicalAddress("")).toBeNull();
    expect(canonicalAddress("unknown")).toBeNull();
    expect(canonicalAddress("203.0.113")).toBeNull();
    expect(canonicalAddress("203.0.113.7, 198.51.100.2")).toBeNull();
  });
});

describe("attemptKey", () => {
  it("is 64 hex characters and safe as a document name", () => {
    expect(attemptKey("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/);
    expect(attemptKey("2001:db8:1:2::/64")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the same key for the same address and a different one otherwise", () => {
    expect(attemptKey("203.0.113.7")).toBe(attemptKey("203.0.113.7"));
    expect(attemptKey("203.0.113.7")).not.toBe(attemptKey("203.0.113.8"));
  });
});
