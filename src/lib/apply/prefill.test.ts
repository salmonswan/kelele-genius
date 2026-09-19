import { describe, expect, it } from "vitest";
import { emptyForm, prefillFromAccount } from "./schema";

const account = { name: "Amara Nakato", email: "amara@example.com" };

describe("prefillFromAccount", () => {
  it("fills an empty name and email from the account", () => {
    const out = prefillFromAccount(emptyForm, account);
    expect(out.name).toBe("Amara Nakato");
    expect(out.email).toBe("amara@example.com");
  });

  it("never overwrites what the person typed", () => {
    const typed = { ...emptyForm, name: "DJ Esco", email: "esco@example.com" };
    const out = prefillFromAccount(typed, account);
    expect(out.name).toBe("DJ Esco");
    expect(out.email).toBe("esco@example.com");
  });

  it("treats a field of only spaces as empty", () => {
    const out = prefillFromAccount({ ...emptyForm, name: "  " }, account);
    expect(out.name).toBe("Amara Nakato");
  });

  it("leaves the rest of the form alone", () => {
    const out = prefillFromAccount({ ...emptyForm, bio: "b" }, account);
    expect(out.bio).toBe("b");
    expect(out.heroImages).toBe(emptyForm.heroImages);
  });
});
