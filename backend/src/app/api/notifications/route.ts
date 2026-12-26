import { handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listNotifications } from "@/lib/services/notifications";

export async function GET(request: Request) {
  try {
    const { user } = await requireUser();
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get("unreadOnly") === "true";
    const take = Number.parseInt(url.searchParams.get("take") ?? "100", 10);
    return ok(
      await listNotifications(user.id, {
        unreadOnly,
        take: Number.isFinite(take) ? take : 100,
      }),
    );
  } catch (error) {
    return handleError(error);
  }
}
