import {
  getDownloadURL,
  ref,
  uploadBytes,
  type UploadMetadata,
} from "firebase/storage";
import { storage } from "./client";

export async function uploadImage(
  file: File,
  pathPrefix: string,
): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  const path = `${pathPrefix}/${stamp}-${rand}.${ext}`;

  const metadata: UploadMetadata = {
    contentType: file.type || undefined,
    cacheControl: "public, max-age=31536000, immutable",
  };

  const r = ref(storage, path);
  await uploadBytes(r, file, metadata);
  return getDownloadURL(r);
}
