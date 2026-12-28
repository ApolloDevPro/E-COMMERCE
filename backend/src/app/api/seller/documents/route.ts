import { handleError, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { addSellerDocument, sellerDocumentSchema } from "@/lib/services/seller";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = sellerDocumentSchema.parse(await readJson(request));
    const document = await addSellerDocument(session.user.id, body);
    await writeAudit({
      userId: session.user.id,
      action: "seller_document_uploaded",
      entityType: "SellerDocument",
      entityId: document.id,
      metadata: { type: document.type },
    });
    return ok(document, 201);
  } catch (error) {
    return handleError(error);
  }
}
