import {
  getDownloadURL,
  ref,
  uploadBytes,
  type UploadMetadata,
} from "firebase/storage";
import { storage } from "./client";

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
};

// The cropper hands us a canvas Blob, which has no `.name`, so the
// extension has to come from the MIME type instead of the file name.
function extensionFor(contentType: string): string {
  return EXTENSION_BY_TYPE[contentType] ?? "bin";
}

export async function uploadImage(
  data: Blob,
  uid: string,
): Promise<string> {
  if (!uid) {
    throw new Error(
      "uploadImage requires a signed-in uid to build the storage path",
    );
  }

  const ext = extensionFor(data.type);
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  const path = `creator-applications/${uid}/${stamp}-${rand}.${ext}`;

  const metadata: UploadMetadata = {
    contentType: data.type || undefined,
    cacheControl: "public, max-age=31536000, immutable",
  };

  const r = ref(storage, path);
  await uploadBytes(r, data, metadata);
  return getDownloadURL(r);
}
