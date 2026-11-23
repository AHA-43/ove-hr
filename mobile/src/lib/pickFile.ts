// File picking for document uploads (web / home-screen app). Large photos are downscaled to keep uploads fast.
import { Platform } from "react-native";

export type Picked = { blob: Blob; name: string; mime: string; previewUri: string | null };
export const MAX_BYTES = 10 * 1024 * 1024;

export function pickFile(accept = "image/*,application/pdf"): Promise<Picked | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return resolve(null);
      try {
        resolve(await prepare(f));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}

async function prepare(f: File): Promise<Picked> {
  if (f.type === "application/pdf") {
    if (f.size > MAX_BYTES) throw new Error("too large");
    return { blob: f, name: f.name, mime: f.type, previewUri: null };
  }
  if (!f.type.startsWith("image/")) throw new Error("mime type not supported");
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    if (scale < 1 || f.size > 1_500_000 || !/^image\/(jpeg|png)$/.test(f.type)) {
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
      if (blob) return { blob, name: f.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", previewUri: URL.createObjectURL(blob) };
    }
  } catch {
    /* browser can't decode it (e.g. HEIC outside Safari): upload the original */
  }
  if (f.size > MAX_BYTES) throw new Error("too large");
  return { blob: f, name: f.name, mime: f.type || "image/jpeg", previewUri: URL.createObjectURL(f) };
}

/** Opens a URL produced after an await without being treated as a pop-up (window first, address later). */
export async function openAfter(getUrl: () => Promise<string>) {
  if (Platform.OS !== "web") {
    const { Linking } = await import("react-native");
    return Linking.openURL(await getUrl());
  }
  const win = window.open("", "_blank");
  try {
    const url = await getUrl();
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch (e) {
    win?.close();
    throw e;
  }
}
