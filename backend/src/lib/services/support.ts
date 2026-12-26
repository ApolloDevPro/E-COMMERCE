import { z } from "zod";
import type { Prisma, TicketCategory, TicketPriority, TicketStatus } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { notify, notifyAdmins } from "@/lib/services/notifications";
import { newReference } from "@/lib/services/refunds";

export const TICKET_CATEGORIES = [
  "QUESTION",
  "COMPLAINT",
  "FEEDBACK",
  "ORDER_ISSUE",
  "RETURN_REFUND",
  "OTHER",
] as const;

export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const TICKET_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_CUSTOMER",
  "RESOLVED",
  "CLOSED",
] as const;

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(254),
  phone: z.string().trim().max(30).optional().nullable().or(z.literal("")),
  subject: z.string().trim().min(3, "Enter a subject").max(160),
  message: z
    .string()
    .trim()
    .min(10, "Please describe your message in at least 10 characters")
    .max(4000),
  category: z.enum(TICKET_CATEGORIES).optional().default("QUESTION"),
  orderNumber: z.string().trim().max(40).optional().nullable().or(z.literal("")),
});

export const replyTicketSchema = z.object({
  message: z.string().trim().min(1, "Enter a message").max(4000),
  isInternal: z.boolean().optional().default(false),
  status: z.enum(TICKET_STATUSES).optional(),
});

export const updateTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  assignedToId: z.string().trim().nullable().optional(),
});

const ticketInclude = {
  messages: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.SupportTicketInclude;

type TicketWithMessages = Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>;

function toMessageView(m: TicketWithMessages["messages"][number]) {
  return {
    id: m.id,
    authorId: m.authorId,
    authorName: m.authorName,
    authorType: m.authorType,
    body: m.body,
    isInternal: m.isInternal,
    createdAt: m.createdAt,
  };
}

function toTicketView(
  ticket: TicketWithMessages,
  options: { includeInternal?: boolean; order?: { id: string; orderNumber: string; status: string; grandTotal: number; currency: string } | null } = {},
) {
  const messages = ticket.messages
    .filter((m) => options.includeInternal || !m.isInternal)
    .map(toMessageView);
  return {
    id: ticket.id,
    reference: ticket.reference,
    userId: ticket.userId,
    guestName: ticket.guestName,
    email: ticket.email,
    phone: ticket.phone,
    subject: ticket.subject,
    category: ticket.category,
    status: ticket.status,
    priority: ticket.priority,
    orderId: ticket.orderId,
    order: options.order ?? null,
    assignedToId: ticket.assignedToId,
    closedAt: ticket.closedAt,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    messages,
    lastMessage: messages.length > 0 ? messages[messages.length - 1] : null,
  };
}

export type TicketView = ReturnType<typeof toTicketView>;

async function ticketOrderSummary(orderId: string | null) {
  if (!orderId) return null;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      grandTotal: true,
      currency: true,
      userId: true,
      email: true,
    },
  });
  if (!order) return null;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    grandTotal: Number(order.grandTotal),
    currency: order.currency,
  };
}

export async function createContactTicket(
  input: z.infer<typeof contactSchema>,
  actor: { userId?: string | null; email?: string | null; name?: string | null },
) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const category: TicketCategory = input.category;
  let orderId: string | null = null;
  if (input.orderNumber) {
    const order = await prisma.order.findFirst({
      where: { orderNumber: input.orderNumber.trim().toUpperCase() },
      select: { id: true, userId: true, email: true },
    });
    if (order && (order.email.toLowerCase() === email || (actor.userId && order.userId === actor.userId))) {
      orderId = order.id;
    }
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const created = await tx.supportTicket.create({
      data: {
        reference: newReference("TKT"),
        userId: actor.userId ?? null,
        guestName: actor.userId ? null : name,
        email,
        phone: input.phone || null,
        subject: input.subject,
        category,
        status: "OPEN",
        priority: category === "COMPLAINT" ? "HIGH" : "MEDIUM",
        orderId,
      },
    });
    await tx.ticketMessage.create({
      data: {
        ticketId: created.id,
        authorId: actor.userId ?? null,
        authorName: name,
        authorType: actor.userId ? "CUSTOMER" : "GUEST",
        body: input.message,
      },
    });
    return tx.supportTicket.findUniqueOrThrow({
      where: { id: created.id },
      include: ticketInclude,
    });
  });

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "support_ticket_created",
    entityType: "SupportTicket",
    entityId: ticket.id,
    metadata: { reference: ticket.reference, category },
  });
  await notifyAdmins({
    category: "support",
    type: "SUPPORT_TICKET",
    title: "New support ticket",
    body: `${ticket.reference}: ${ticket.subject} — from ${name} (${email}).`,
    data: { ticketId: ticket.id, reference: ticket.reference },
  });
  if (actor.userId) {
    await notify({
      userId: actor.userId,
      email,
      category: "support",
      type: "SUPPORT_TICKET_ACK",
      title: "We received your message",
      body: `Your support request ${ticket.reference} ("${ticket.subject}") has been received. Our team will reply soon.`,
      data: { ticketId: ticket.id, reference: ticket.reference },
    });
  }
  return toTicketView(ticket);
}

export async function listTicketsForUser(userId: string) {
  const tickets = await prisma.supportTicket.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: ticketInclude,
  });
  return tickets.map((t) => toTicketView(t));
}

export async function getTicketForUser(id: string, userId: string) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId },
    include: ticketInclude,
  });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  return toTicketView(ticket, { order: await ticketOrderSummary(ticket.orderId) });
}

export async function replyToTicketAsCustomer(
  id: string,
  input: z.infer<typeof replyTicketSchema>,
  actor: { userId: string; name: string },
) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId: actor.userId },
    include: ticketInclude,
  });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  const reopened = ticket.status === "RESOLVED" || ticket.status === "CLOSED";
  return addReply(id, input, {
    authorId: actor.userId,
    authorName: actor.name,
    authorType: "CUSTOMER",
    isStaff: false,
    reopened,
  });
}

export async function listTicketsAdmin(input: {
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  search?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 25));
  const where: Prisma.SupportTicketWhereInput = {};
  if (input.status) where.status = input.status;
  if (input.priority) where.priority = input.priority;
  if (input.category) where.category = input.category;
  if (input.search) {
    where.OR = [
      { reference: { contains: input.search, mode: "insensitive" } },
      { subject: { contains: input.search, mode: "insensitive" } },
      { email: { contains: input.search, mode: "insensitive" } },
      { guestName: { contains: input.search, mode: "insensitive" } },
    ];
  }
  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: ticketInclude,
    }),
    prisma.supportTicket.count({ where }),
  ]);
  return {
    items: tickets.map((t) => toTicketView(t, { includeInternal: true })),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function getTicketAdmin(id: string) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id }, include: ticketInclude });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  return toTicketView(ticket, {
    includeInternal: true,
    order: await ticketOrderSummary(ticket.orderId),
  });
}

export async function replyToTicketAsStaff(
  id: string,
  input: z.infer<typeof replyTicketSchema>,
  actor: { userId: string; name: string },
) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id }, include: ticketInclude });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  if (ticket.status === "CLOSED" && !input.status && !input.isInternal) {
    throw new AppError("This ticket is closed. Reopen it before replying.", 409, "TICKET_CLOSED");
  }
  return addReply(id, input, {
    authorId: actor.userId,
    authorName: actor.name,
    authorType: "STAFF",
    isStaff: true,
    reopened: false,
  });
}

async function addReply(
  ticketId: string,
  input: z.infer<typeof replyTicketSchema>,
  meta: {
    authorId: string | null;
    authorName: string;
    authorType: string;
    isStaff: boolean;
    reopened: boolean;
  },
) {
  const ticket = await prisma.supportTicket.findUniqueOrThrow({
    where: { id: ticketId },
    include: ticketInclude,
  });
  let nextStatus: TicketStatus = ticket.status;
  if (meta.isStaff) {
    if (input.status) nextStatus = input.status;
    else if (!input.isInternal) {
      nextStatus =
        ticket.status === "OPEN" || ticket.status === "WAITING_CUSTOMER"
          ? "WAITING_CUSTOMER"
          : ticket.status;
    } else if (ticket.status === "OPEN") {
      nextStatus = "IN_PROGRESS";
    }
  } else {
    nextStatus = "OPEN";
  }
  const updated = await prisma.$transaction(async (tx) => {
    await tx.ticketMessage.create({
      data: {
        ticketId,
        authorId: meta.authorId,
        authorName: meta.authorName,
        authorType: meta.authorType,
        body: input.message,
        isInternal: meta.isStaff && Boolean(input.isInternal),
      },
    });
    return tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: nextStatus,
        closedAt: nextStatus === "CLOSED" ? new Date() : null,
      },
      include: ticketInclude,
    });
  });

  await writeAudit({
    userId: meta.authorId ?? undefined,
    action: meta.isStaff ? "support_ticket_replied" : "support_ticket_customer_reply",
    entityType: "SupportTicket",
    entityId: ticketId,
    metadata: { reference: ticket.reference, internal: Boolean(input.isInternal), status: nextStatus },
  });

  const isInternal = meta.isStaff && Boolean(input.isInternal);
  if (meta.isStaff && !isInternal) {
    await notify({
      userId: ticket.userId,
      email: ticket.email,
      phone: ticket.phone,
      isRegistered: Boolean(ticket.userId),
      category: "support",
      type: "SUPPORT_REPLY",
      title: `Update on ticket ${ticket.reference}`,
      body: `Our support team replied to "${ticket.subject}": ${input.message.slice(0, 400)}`,
      data: { ticketId, reference: ticket.reference },
    });
  } else if (!meta.isStaff) {
    await notifyAdmins({
      category: "support",
      type: "SUPPORT_CUSTOMER_REPLY",
      title: `Customer replied to ${ticket.reference}`,
      body: `${meta.authorName} replied to "${ticket.subject}": ${input.message.slice(0, 300)}`,
      data: { ticketId, reference: ticket.reference },
    });
  }
  return toTicketView(updated, {
    includeInternal: meta.isStaff,
    order: await ticketOrderSummary(updated.orderId),
  });
}

export async function updateTicketAdmin(
  id: string,
  input: z.infer<typeof updateTicketSchema>,
  actor: { userId: string },
) {
  const existing = await prisma.supportTicket.findUnique({ where: { id } });
  if (!existing) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  const data: Prisma.SupportTicketUpdateInput = {};
  if (input.status !== undefined) {
    data.status = input.status;
    data.closedAt =
      input.status === "CLOSED" || input.status === "RESOLVED" ? new Date() : null;
  }
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.category !== undefined) data.category = input.category;
  if (input.assignedToId !== undefined) {
    data.assignedToId = input.assignedToId || null;
  }
  const updated = await prisma.supportTicket.update({
    where: { id },
    data,
    include: ticketInclude,
  });
  await writeAudit({
    userId: actor.userId,
    action: "support_ticket_updated",
    entityType: "SupportTicket",
    entityId: id,
    metadata: { reference: existing.reference, changes: input },
  });
  if (input.status && input.status !== existing.status) {
    await notify({
      userId: existing.userId,
      email: existing.email,
      phone: existing.phone,
      isRegistered: Boolean(existing.userId),
      category: "support",
      type: "SUPPORT_STATUS",
      title: `Ticket ${existing.reference} is now ${input.status.replaceAll("_", " ").toLowerCase()}`,
      body: `The status of your support request "${existing.subject}" changed to ${input.status.replaceAll("_", " ").toLowerCase()}.`,
      data: { ticketId: id, reference: existing.reference },
    });
  }
  return toTicketView(updated, {
    includeInternal: true,
    order: await ticketOrderSummary(updated.orderId),
  });
}

export async function closeTicketAsCustomer(id: string, userId: string) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId },
    include: ticketInclude,
  });
  if (!ticket) throw new AppError("Ticket not found", 404, "TICKET_NOT_FOUND");
  if (ticket.status === "CLOSED") return toTicketView(ticket);
  const updated = await prisma.supportTicket.update({
    where: { id },
    data: { status: "CLOSED", closedAt: new Date() },
    include: ticketInclude,
  });
  await writeAudit({
    userId,
    action: "support_ticket_closed_by_customer",
    entityType: "SupportTicket",
    entityId: id,
    metadata: { reference: ticket.reference },
  });
  return toTicketView(updated);
}
