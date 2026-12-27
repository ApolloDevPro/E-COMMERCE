import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { writeAudit } from "@/lib/audit";

export const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  source: z.string().trim().max(60).optional().nullable(),
});

export async function subscribeToNewsletter(input: z.infer<typeof subscribeSchema>) {
  const existing = await prisma.newsletterSubscriber.findUnique({
    where: { email: input.email },
  });
  if (existing) {
    if (!existing.isActive) {
      const restored = await prisma.newsletterSubscriber.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
      return { subscribed: true, alreadySubscribed: false, id: restored.id };
    }
    return { subscribed: true, alreadySubscribed: true, id: existing.id };
  }
  const created = await prisma.newsletterSubscriber.create({
    data: { email: input.email, source: input.source || "storefront" },
  });
  await writeAudit({
    action: "newsletter_subscribed",
    entityType: "NewsletterSubscriber",
    entityId: created.id,
  });
  return { subscribed: true, alreadySubscribed: false, id: created.id };
}

export async function listSubscribersAdmin() {
  const items = await prisma.newsletterSubscriber.findMany({
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  return items.map((s) => ({
    id: s.id,
    email: s.email,
    isActive: s.isActive,
    source: s.source,
    createdAt: s.createdAt,
  }));
}

export async function unsubscribeById(id: string, userId?: string) {
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { id } });
  if (!existing) throw new AppError("Subscriber not found", 404, "SUBSCRIBER_NOT_FOUND");
  await prisma.newsletterSubscriber.update({
    where: { id },
    data: { isActive: false },
  });
  await writeAudit({
    userId,
    action: "newsletter_unsubscribed",
    entityType: "NewsletterSubscriber",
    entityId: id,
  });
  return { unsubscribed: true };
}
