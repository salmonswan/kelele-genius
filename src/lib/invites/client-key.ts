import { createHash } from "node:crypto";
import { isIP } from "node:net";

// Only called on text that isIP has already accepted as IPv6.
function v6Groups(addr: string): number[] {
  let text = addr;
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const [a, b, c, d] = tail.split(".").map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = text.split("::");
  const left = head ? head.split(":") : [];
  const right = rest ? rest.split(":") : [];
  const fill = text.includes("::") ? 8 - left.length - right.length : 0;
  return [...left, ...Array<string>(fill).fill("0"), ...right].map((g) => parseInt(g, 16));
}

// One address in, one spelling out, or null when it is not an address.
// A whole list ("a, b") is refused on purpose: the caller picks the one
// value it trusts before asking.
export function canonicalAddress(raw: string | null | undefined): string | null {
  let text = (raw ?? "").trim();
  if (text.startsWith("[")) {
    const close = text.indexOf("]");
    if (close === -1) return null;
    text = text.slice(1, close);
  } else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(text)) {
    text = text.slice(0, text.lastIndexOf(":"));
  }
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);

  const kind = isIP(text);
  if (kind === 4) return text;
  if (kind !== 6) return null;

  const g = v6Groups(text);
  const mapped = g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff;
  if (mapped) return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  // The first 64 bits. One household or one phone holds the whole block and
  // changes the rest at will, so the rest cannot tell two callers apart.
  return `${g.slice(0, 4).map((n) => n.toString(16)).join(":")}::/64`;
}

// The document name. A hash keeps raw addresses out of the database. It is
// not strong privacy: every IPv4 address could be tried in an afternoon.
export function attemptKey(address: string): string {
  return createHash("sha256").update(address).digest("hex");
}
