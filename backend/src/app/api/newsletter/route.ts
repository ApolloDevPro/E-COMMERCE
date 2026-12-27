import { handleError, ok, readJson } from "@/lib/http";
import { getSettings } from "@/lib/services/settings";
import { subscribeSchema, subscribeToNewsletter } from "@/lib/services/newsletter";

export async function POST(request: Request) {
  try {
    const settings = await getSettings();
    if (!settings.newsletterEnabled) {
      return ok({ subscribed: false, message: "Newsletter signup is currently disabled." }, 200);
    }
    const body = subscribeSchema.parse(await readJson(request));
    const result = await subscribeToNewsletter(body);
    return ok(result, 201);
  } catch (error) {
    return handleError(error);
  }
}
