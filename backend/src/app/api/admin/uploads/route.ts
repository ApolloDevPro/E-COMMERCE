import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AppError, handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  detectImageMime,
  publicBaseUrl,
  uploadsRoot,
} from "@/lib/uploads";

const ALLOWED_FOLDERS = new Set(["products", "categories", "brands", "banners"]);

import { containsMalwareSignature } from "@/lib/uploads";

export async function POST(request: Request) {
  try {
    const form = await request.formData().catch(() => null);
    const rawFolder = form?.get("folder");
    const folder = typeof rawFolder === "string" && rawFolder.trim() ? rawFolder.trim() : "products";
    if (!ALLOWED_FOLDERS.has(folder)) {
      throw new AppError("Unsupported upload folder", 422, "INVALID_FOLDER");
    }

    await requirePermission(
      folder === "banners" ? PERMISSIONS.CONTENT_MANAGE : PERMISSIONS.CATALOGUE_MANAGE,
    );

    const file = form?.get("file");
    if (!file || typeof file === "string") {
      throw new AppError("Choose an image file to upload", 422, "FILE_REQUIRED");
    }
    const ext = IMAGE_MIME_TYPES[file.type];
    if (!ext) {
      throw new AppError(
        "Only JPEG, PNG, WebP or GIF images are accepted",
        415,
        "UNSUPPORTED_IMAGE_TYPE",
      );
    }
    if (file.size === 0) {
      throw new AppError("The selected image is empty", 422, "EMPTY_IMAGE");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new AppError("Images must be 5 MB or smaller", 413, "IMAGE_TOO_LARGE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageMime(buffer);
    if (!detected || detected !== file.type) {
      throw new AppError(
        "The selected file is not a valid JPEG, PNG, WebP or GIF image",
        415,
        "UNSUPPORTED_IMAGE_TYPE",
      );
    }
    if (containsMalwareSignature(buffer)) {
      throw new AppError("The upload was rejected by the security scanner", 422, "MALWARE_DETECTED");
    }

    const detectedExt = IMAGE_MIME_TYPES[detected];
    const targetDir = path.join(uploadsRoot, folder);
    await mkdir(targetDir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${detectedExt}`;
    await writeFile(path.join(targetDir, filename), buffer);

    return ok({
      url: `${publicBaseUrl()}/uploads/${folder}/${filename}`,
      filename,
      folder,
      size: file.size,
      type: detected,
    });
  } catch (error) {
    return handleError(error);
  }
}
