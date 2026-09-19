import { IMAGE_MAX_BYTES } from "./schema";

// Makes a picture small enough to upload. Phone photos are often 3 to 5 MB,
// so rather than refuse them, a picture over the limit is redrawn as a JPEG,
// first at a sensible size and then smaller, until it fits. Each pass lowers
// the quality a little and the size by a fifth. A picture already under the
// limit is kept exactly as it is.
//
// Throws with a message a person can act on if the browser cannot read the
// file or it will not shrink far enough.
export async function shrinkImage(file: Blob, maxBytes = IMAGE_MAX_BYTES): Promise<Blob> {
  if (file.size <= maxBytes) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    console.error("[shrink-image] could not read the picture", err);
    throw new Error("We could not read this picture. Try a JPG or PNG file.");
  }

  try {
    let longest = Math.min(2560, Math.max(bitmap.width, bitmap.height));
    let quality = 0.85;
    for (let pass = 0; pass < 6; pass++) {
      const scale = longest / Math.max(bitmap.width, bitmap.height);
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser cannot resize pictures.");
      // JPEG has no transparency, so transparent areas become white rather
      // than black.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (!blob) throw new Error("This browser cannot resize pictures.");
      if (blob.size <= maxBytes) return blob;
      longest = Math.round(longest * 0.8);
      quality = Math.max(0.6, quality - 0.08);
    }
    console.error("[shrink-image] still too big after six passes", file.size);
    throw new Error("This picture is too big even after shrinking. Try a smaller one.");
  } finally {
    bitmap.close();
  }
}
