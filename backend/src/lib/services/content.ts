import { z } from "zod";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export const pageSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens"),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(50000),
  metaTitle: z.string().trim().max(180).optional().nullable(),
  metaDescription: z.string().trim().max(320).optional().nullable(),
  isPublished: z.boolean().optional().default(true),
});

export const updatePageSchema = pageSchema.partial();

export const faqSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(1).max(5000),
  category: z.string().trim().max(60).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateFaqSchema = faqSchema.partial();

export async function listPagesPublic() {
  return prisma.contentPage.findMany({
    where: { isPublished: true },
    orderBy: { title: "asc" },
    select: { id: true, slug: true, title: true, updatedAt: true },
  });
}

export async function getPagePublic(slug: string) {
  const page = await prisma.contentPage.findFirst({ where: { slug, isPublished: true } });
  if (!page) throw new AppError("Page not found", 404, "PAGE_NOT_FOUND");
  return page;
}

export async function listPagesAdmin() {
  return prisma.contentPage.findMany({ orderBy: { updatedAt: "desc" } });
}

export async function createPage(input: z.infer<typeof pageSchema>, userId?: string) {
  const existing = await prisma.contentPage.findUnique({ where: { slug: input.slug } });
  if (existing) throw new AppError("A page with this slug already exists", 409, "SLUG_IN_USE");
  const page = await prisma.contentPage.create({
    data: {
      slug: input.slug,
      title: input.title,
      body: input.body,
      metaTitle: input.metaTitle || null,
      metaDescription: input.metaDescription || null,
      isPublished: input.isPublished,
    },
  });
  await writeAudit({
    userId,
    action: "content_page_created",
    entityType: "ContentPage",
    entityId: page.id,
    metadata: { slug: page.slug },
  });
  return page;
}

export async function updatePage(
  id: string,
  input: z.infer<typeof updatePageSchema>,
  userId?: string,
) {
  const existing = await prisma.contentPage.findUnique({ where: { id } });
  if (!existing) throw new AppError("Page not found", 404, "PAGE_NOT_FOUND");
  if (input.slug && input.slug !== existing.slug) {
    const clash = await prisma.contentPage.findUnique({ where: { slug: input.slug } });
    if (clash) throw new AppError("A page with this slug already exists", 409, "SLUG_IN_USE");
  }
  const data: Record<string, unknown> = {};
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.title !== undefined) data.title = input.title;
  if (input.body !== undefined) data.body = input.body;
  if (input.metaTitle !== undefined) data.metaTitle = input.metaTitle || null;
  if (input.metaDescription !== undefined) data.metaDescription = input.metaDescription || null;
  if (input.isPublished !== undefined) data.isPublished = input.isPublished;
  const page = await prisma.contentPage.update({ where: { id }, data });
  await writeAudit({
    userId,
    action: "content_page_updated",
    entityType: "ContentPage",
    entityId: page.id,
    metadata: { slug: page.slug },
  });
  return page;
}

export async function deletePage(id: string, userId?: string) {
  const existing = await prisma.contentPage.findUnique({ where: { id } });
  if (!existing) throw new AppError("Page not found", 404, "PAGE_NOT_FOUND");
  await prisma.contentPage.delete({ where: { id } });
  await writeAudit({
    userId,
    action: "content_page_deleted",
    entityType: "ContentPage",
    entityId: id,
    metadata: { slug: existing.slug },
  });
  return { deleted: true };
}

export async function listFaqsPublic() {
  return prisma.faq.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}

export async function listFaqsAdmin() {
  return prisma.faq.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}

export async function createFaq(input: z.infer<typeof faqSchema>, userId?: string) {
  const faq = await prisma.faq.create({
    data: {
      question: input.question,
      answer: input.answer,
      category: input.category || null,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });
  await writeAudit({ userId, action: "faq_created", entityType: "Faq", entityId: faq.id });
  return faq;
}

export async function updateFaq(
  id: string,
  input: z.infer<typeof updateFaqSchema>,
  userId?: string,
) {
  const existing = await prisma.faq.findUnique({ where: { id } });
  if (!existing) throw new AppError("FAQ not found", 404, "FAQ_NOT_FOUND");
  const data: Record<string, unknown> = {};
  if (input.question !== undefined) data.question = input.question;
  if (input.answer !== undefined) data.answer = input.answer;
  if (input.category !== undefined) data.category = input.category || null;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  const faq = await prisma.faq.update({ where: { id }, data });
  await writeAudit({ userId, action: "faq_updated", entityType: "Faq", entityId: faq.id });
  return faq;
}

export async function deleteFaq(id: string, userId?: string) {
  const existing = await prisma.faq.findUnique({ where: { id } });
  if (!existing) throw new AppError("FAQ not found", 404, "FAQ_NOT_FOUND");
  await prisma.faq.delete({ where: { id } });
  await writeAudit({ userId, action: "faq_deleted", entityType: "Faq", entityId: id });
  return { deleted: true };
}
