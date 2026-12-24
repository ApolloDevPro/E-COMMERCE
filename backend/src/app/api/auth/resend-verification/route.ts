import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { resendVerification } from "@/lib/services/auth";

const schema = z.object({ identifier: z.string().trim().min(3).max(254) });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await readJson(request));
    return ok(await resendVerification(body.identifier));
  } catch (error) {
    return handleError(error);
  }
}
