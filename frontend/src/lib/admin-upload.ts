import { apiFetch } from "@/lib/api";

export type UploadFolder = "products" | "categories" | "brands" | "banners";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadAdminImage(file: File, folder: UploadFolder): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Only JPEG, PNG, WebP or GIF images are accepted.");
  }
  if (file.size === 0) {
    throw new Error("The selected image file is empty.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Images must be 5 MB or smaller.");
  }

  const body = new FormData();
  body.append("folder", folder);
  body.append("file", file);

  const res = await apiFetch("/api/admin/uploads", {
    method: "POST",
    body,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "Could not upload image.");
  }
  const url = json?.data?.url ?? json?.url;
  if (typeof url !== "string" || !url) {
    throw new Error("Upload did not return an image URL.");
  }
  return url;
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^https?:\/\/\S+$/i.test(trimmed);
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}
