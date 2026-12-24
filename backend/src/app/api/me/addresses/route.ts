import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { addressSchema, createAddress, listAddresses } from "@/lib/services/profile";

export async function GET() {
  try {
    const { user } = await requireUser();
    return ok(await listAddresses(user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();
    const body = addressSchema.parse(await readJson(request));
    return ok(await createAddress(user.id, body), 201);
  } catch (error) {
    return handleError(error);
  }
}
