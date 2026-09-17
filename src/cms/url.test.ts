import { describe, expect, it } from "vitest";
import { buildItemsUrl, mergeFilter } from "./url";

const BASE = "https://cms.example.test";

describe("buildItemsUrl", () => {
  it("puts the collection in the path and the fields in a comma list", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "posts", fields: ["id", "title"] }));
    expect(url.pathname).toBe("/items/posts");
    expect(url.searchParams.get("fields")).toBe("id,title");
  });

  it("sends the filter as JSON, which Directus accepts and is far easier to read than bracket syntax", () => {
    const url = new URL(
      buildItemsUrl(BASE, {
        collection: "posts",
        fields: ["id"],
        filter: { slug: { _eq: "hello-world" } },
      }),
    );
    expect(url.searchParams.get("filter")).toBe('{"slug":{"_eq":"hello-world"}}');
  });

  it("joins sort fields with a comma and keeps the leading minus that means descending", () => {
    const url = new URL(
      buildItemsUrl(BASE, { collection: "posts", fields: ["id"], sort: ["-published_at"] }),
    );
    expect(url.searchParams.get("sort")).toBe("-published_at");
  });

  it("omits filter, sort and limit entirely when they are not given", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "team_members", fields: ["id"] }));
    expect(url.searchParams.has("filter")).toBe(false);
    expect(url.searchParams.has("sort")).toBe(false);
    expect(url.searchParams.has("limit")).toBe(false);
  });

  it("sends limit 0 rather than dropping it, because 0 is a real limit and not an absent one", () => {
    const url = new URL(buildItemsUrl(BASE, { collection: "posts", fields: ["id"], limit: 0 }));
    expect(url.searchParams.get("limit")).toBe("0");
  });

  it("keeps a base address that already has a path, instead of replacing it", () => {
    const url = buildItemsUrl("https://cms.example.test/directus", {
      collection: "posts",
      fields: ["id"],
    });
    expect(url).toContain("/directus/items/posts");
  });
});

describe("mergeFilter", () => {
  it("returns the second filter when there is no first one", () => {
    expect(mergeFilter(undefined, { status: { _eq: "published" } })).toEqual({
      status: { _eq: "published" },
    });
  });

  it("combines two filters with _and so neither is dropped", () => {
    expect(mergeFilter({ slug: { _eq: "a" } }, { status: { _eq: "published" } })).toEqual({
      _and: [{ slug: { _eq: "a" } }, { status: { _eq: "published" } }],
    });
  });
});
