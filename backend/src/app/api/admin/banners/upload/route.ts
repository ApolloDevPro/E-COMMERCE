import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { handleError, ok, AppError } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  bannerUploadsDir,
  publicBaseUrl,
} from "@/lib/uploads";

export async function POST(request: Request) {
  try {
    await requirePermission(PERMISSIONS.CONTENT_MANAGE);
    const form = await request.formData().catch(() => null);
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
    await mkdir(bannerUploadsDir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(bannerUploadsDir, filename), buffer);
    return ok({
      url: `${publicBaseUrl()}/uploads/banners/${filename}`,
      filename,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    return handleError(error);
  }
}
