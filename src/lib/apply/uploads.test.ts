import { describe, expect, it } from "vitest";
import { emptyForm, emptyImage, type ApplyForm, type GalleryEntry } from "./schema";
import {
  newUploadToken,
  placeUploadedUrl,
  tokensInUse,
  uploadSummary,
  type UploadRegistry,
} from "./uploads";

const URL_A = "https://storage.example/a.jpg";

function withHero(token: string, at = 0): ApplyForm {
  const heroImages = emptyForm.heroImages.map((e) => ({ ...e }));
  heroImages[at] = { ...emptyImage(), file: new Blob(["x"]), token };
  return { ...emptyForm, heroImages };
}

describe("putting a finished upload back in its slot", () => {
  it("fills in the hero picture it belongs to and clears its token", () => {
    const form = withHero("u1", 1);
    const patch = placeUploadedUrl(form, "u1", URL_A);

    expect(patch?.heroImages?.[1].uploadedUrl).toBe(URL_A);
    expect(patch?.heroImages?.[1].token).toBeNull();
    // The picture stays on screen while the address arrives.
    expect(patch?.heroImages?.[1].file).not.toBeNull();
    expect(patch?.heroImages?.[0].uploadedUrl).toBeNull();
  });

  it("fills in the profile photo", () => {
    const form: ApplyForm = { ...emptyForm, photoFile: new Blob(["x"]), photoToken: "u2" };
    expect(placeUploadedUrl(form, "u2", URL_A)).toEqual({
      photoUrl: URL_A,
      photoToken: null,
    });
  });

  it("finds a picture inside a project", () => {
    const image = { ...emptyImage(), file: new Blob(["x"]), token: "u3" };
    const form: ApplyForm = {
      ...emptyForm,
      projects: [
        { title: "One", description: "", videoUrls: [], images: [emptyImage()] },
        { title: "Two", description: "", videoUrls: [], images: [emptyImage(), image] },
      ],
    };
    const patch = placeUploadedUrl(form, "u3", URL_A);

    expect(patch?.projects?.[1].images[1].uploadedUrl).toBe(URL_A);
    expect(patch?.projects?.[0].images[0].uploadedUrl).toBeNull();
  });

  it("finds a gallery picture and keeps its AI mark", () => {
    const shot: GalleryEntry = { ...emptyImage(), file: new Blob(["x"]), token: "u4", ai: true };
    const form: ApplyForm = { ...emptyForm, gallery: [shot] };
    const patch = placeUploadedUrl(form, "u4", URL_A);

    expect(patch?.gallery?.[0].uploadedUrl).toBe(URL_A);
    expect(patch?.gallery?.[0].ai).toBe(true);
  });

  // The whole reason slots carry a token rather than owning their upload.
  it("drops the result when the picture was removed while it was in the air", () => {
    expect(placeUploadedUrl(emptyForm, "u5", URL_A)).toBeNull();
  });

  it("drops the result when the picture was replaced by another one", () => {
    // Same slot, a second pick, so a new token. The first upload must not
    // overwrite the second picture.
    const form = withHero("u7", 0);
    expect(placeUploadedUrl(form, "u6", URL_A)).toBeNull();
  });

  it("gives out a different token every time", () => {
    expect(newUploadToken()).not.toBe(newUploadToken());
  });
});

describe("what the person is still waiting for", () => {
  const registry: UploadRegistry = {
    u1: { state: "uploading" },
    u2: { state: "failed", message: "No connection" },
    u3: { state: "uploading" },
  };

  it("counts what is going up and what failed", () => {
    const form: ApplyForm = {
      ...withHero("u1", 0),
      photoToken: "u2",
      gallery: [{ ...emptyImage(), token: "u3", ai: false }],
    };
    expect(uploadSummary(form, registry)).toEqual({ uploading: 2, failed: 1 });
  });

  it("stops counting a picture the moment it is removed", () => {
    // u3 is still in the registry, but nothing in the form points at it.
    const form = withHero("u1", 0);
    expect(uploadSummary(form, registry)).toEqual({ uploading: 1, failed: 0 });
    expect(tokensInUse(form)).toEqual(["u1"]);
  });

  it("counts nothing on a form with no pictures", () => {
    expect(uploadSummary(emptyForm, registry)).toEqual({ uploading: 0, failed: 0 });
  });
});
