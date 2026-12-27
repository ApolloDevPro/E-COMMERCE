import { ok } from "@/lib/http";
import { config } from "@/lib/config";

export async function GET() {
  return ok({
    enabled: Boolean(config.googleClientId && config.googleClientSecret),
  });
}
