import { describe, expect, it } from "vitest";
import { TEMPLATE_KEYS, fillTemplate, renderEmail } from "./template";
import { DEFAULT_TEMPLATES, SIGNATURE } from "./defaults";

describe("fillTemplate", () => {
  it("fills the placeholders it knows", () => {
    expect(fillTemplate("Hi {{first_name}}, welcome to {{site_url}}.", {
      first_name: "Amina", site_url: "https://genius.example",
    })).toEqual({ text: "Hi Amina, welcome to https://genius.example.", unknown: [] });
  });

  it("allows spaces inside the braces", () => {
    expect(fillTemplate("Hi {{ first_name }}.", { first_name: "Amina" }).text).toBe("Hi Amina.");
  });

  it("leaves an unknown placeholder as typed and names it", () => {
    // A typo in the CMS must show up in the admin's preview, not vanish.
    expect(fillTemplate("Hi {{frist_name}} and {{nope}}.", { first_name: "Amina" })).toEqual({
      text: "Hi {{frist_name}} and {{nope}}.", unknown: ["frist_name", "nope"],
    });
  });

  it("fills a placeholder with empty text when the value is empty", () => {
    expect(fillTemplate("Notes: {{feedback}}", { feedback: "" }).text).toBe("Notes: ");
  });

  it("does not fill placeholders that arrive inside a value", () => {
    // A name typed as {{site_url}} must not be expanded a second time.
    expect(fillTemplate("Hi {{name}}.", { name: "{{site_url}}", site_url: "X" }).text).toBe("Hi {{site_url}}.");
  });
});

describe("renderEmail", () => {
  const out = renderEmail(
    { subject: "Hello {{first_name}}", body: "Hi {{first_name}},\n\nLine one.\nLine two.\n\nSee {{link}}" },
    { first_name: "Amina", link: "https://genius.example/apply?a=1&b=2" },
  );

  it("fills the subject and the plain text", () => {
    expect(out.subject).toBe("Hello Amina");
    expect(out.plainText).toBe("Hi Amina,\n\nLine one.\nLine two.\n\nSee https://genius.example/apply?a=1&b=2");
  });

  it("makes one paragraph per blank line and keeps single line breaks", () => {
    expect(out.html).toContain("<p>Hi Amina,</p>");
    expect(out.html).toContain("<p>Line one.<br>Line two.</p>");
  });

  it("turns an address into a link, escaped", () => {
    expect(out.html).toContain('<a href="https://genius.example/apply?a=1&amp;b=2">https://genius.example/apply?a=1&amp;b=2</a>');
  });

  it("escapes anything a person typed, so a name cannot inject markup", () => {
    const evil = renderEmail({ subject: "s", body: "Hi {{name}}" }, { name: '<img src=x onerror="a()">' });
    expect(evil.html).not.toContain("<img");
    expect(evil.html).toContain("&lt;img src=x onerror=&quot;a()&quot;&gt;");
    expect(evil.plainText).toBe('Hi <img src=x onerror="a()">');
  });

  it("strips line breaks from a subject, so nothing can add a header", () => {
    expect(renderEmail({ subject: "Hi {{name}}", body: "b" }, { name: "A\r\nBcc: x@y.test" }).subject)
      .toBe("Hi A Bcc: x@y.test");
  });

  it("reports unknown placeholders from the subject and the body", () => {
    expect(renderEmail({ subject: "{{a}}", body: "{{b}}" }, {}).unknown).toEqual(["a", "b"]);
  });
});

describe("the built-in templates", () => {
  it("has one for every key, and no others", () => {
    expect(Object.keys(DEFAULT_TEMPLATES).sort()).toEqual([...TEMPLATE_KEYS].sort());
  });

  it("is signed the same way in every one", () => {
    for (const key of TEMPLATE_KEYS) {
      expect(DEFAULT_TEMPLATES[key].body.trimEnd().endsWith(SIGNATURE), key).toBe(true);
      expect(DEFAULT_TEMPLATES[key].subject.trim().length, key).toBeGreaterThan(0);
    }
    expect(SIGNATURE).toBe("Genius Team");
  });

  it("uses only placeholders the app can fill", () => {
    const known = ["name", "first_name", "skill", "site_url", "dashboard_url", "reapply_date", "feedback", "link"];
    const vars = Object.fromEntries(known.map((k) => [k, "x"]));
    for (const key of TEMPLATE_KEYS) {
      expect(renderEmail(DEFAULT_TEMPLATES[key], vars).unknown, key).toEqual([]);
    }
  });

  it("contains no long dash", () => {
    for (const key of TEMPLATE_KEYS) {
      expect(/[–—]/.test(DEFAULT_TEMPLATES[key].subject + DEFAULT_TEMPLATES[key].body), key).toBe(false);
    }
  });
});

describe("the CMS setup script and the app agree on the emails", () => {
  it("labels every key, and no others", async () => {
    const { readFileSync } = await import("node:fs");
    const script = readFileSync("scripts/cms-schema.mjs", "utf8");
    const block = script.slice(script.indexOf("const EMAIL_TEMPLATE_LABELS = {"), script.indexOf("const EMAIL_PLACEHOLDER_NOTE"));
    const labelled = [...block.matchAll(/^\s+([a-z_]+): "/gm)].map((m) => m[1]);
    expect(labelled.sort()).toEqual([...TEMPLATE_KEYS].sort());
  });

  it("tells editors about exactly the placeholders the app fills", async () => {
    const { readFileSync } = await import("node:fs");
    const script = readFileSync("scripts/cms-schema.mjs", "utf8");
    const note = script.slice(script.indexOf("const EMAIL_PLACEHOLDER_NOTE"), script.indexOf("const EMAIL_TEMPLATES = {"));
    const named = [...new Set([...note.matchAll(/\{\{([a-z_]+)\}\}/g)].map((m) => m[1]))];
    expect(named.sort()).toEqual(
      ["name", "first_name", "skill", "site_url", "dashboard_url", "reapply_date", "feedback", "link"].sort(),
    );
  });
});
