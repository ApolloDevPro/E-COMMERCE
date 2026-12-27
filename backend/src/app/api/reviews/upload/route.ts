import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AppError, handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  VIDEO_MIME_TYPES,
  containsMalwareSignature,
  detectImageMime,
  detectVideoMime,
  publicBaseUrl,
  uploadsRoot,
} from "@/lib/uploads";

export async function POST(request: Request) {
  try {
    await requireUser();
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string") {
      throw new AppError("Choose a photo or video to upload", 422, "FILE_REQUIRED");
    }
    const kind = file.type.startsWith("video/") ? "video" : "image";
    const mimeMap = kind === "video" ? VIDEO_MIME_TYPES : IMAGE_MIME_TYPES;
    const ext = mimeMap[file.type];
    if (!ext) {
      throw new AppError(
        kind === "video"
          ? "Only MP4 or WebM videos are accepted"
          : "Only JPEG, PNG, WebP or GIF images are accepted",
        415,
        "UNSUPPORTED_FILE_TYPE",
      );
    }
    const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size === 0) throw new AppError("The selected file is empty", 422, "EMPTY_FILE");
    if (file.size > maxBytes) {
      throw new AppError(
        kind === "video" ? "Videos must be 20 MB or smaller" : "Images must be 5 MB or smaller",
        413,
        "FILE_TOO_LARGE",
      );
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = kind === "video" ? detectVideoMime(buffer) : detectImageMime(buffer);
    if (!detected || detected !== file.type) {
      throw new AppError("The selected file content is not valid", 415, "INVALID_FILE");
    }
    if (containsMalwareSignature(buffer)) {
      throw new AppError("The upload was rejected by the security scanner", 422, "MALWARE_DETECTED");
    }
    const folder = "reviews";
    const targetDir = path.join(uploadsRoot, folder);
    await mkdir(targetDir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
    await writeFile(path.join(targetDir, filename), buffer);
    return ok({
      url: `${publicBaseUrl()}/uploads/${folder}/${filename}`,
      filename,
      kind,
      size: file.size,
      type: detected,
    });
  } catch (error) {
    return handleError(error);
  }
}
