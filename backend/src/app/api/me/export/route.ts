import { handleError } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { exportPersonalData } from "@/lib/services/profile";

export async function GET() {
  try {
    const { user } = await requireUser();
    const data = await exportPersonalData(user.id);
    return new Response(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="shopkart-personal-data-${new Date()
          .toISOString()
          .slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
