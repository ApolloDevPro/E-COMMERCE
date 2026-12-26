import { prisma } from "@/lib/prisma";
import { sendEmail, sendSms } from "@/lib/notify";
import { resolveChannels, type NotificationCategory } from "@/lib/notifications";

function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export type NotifyInput = {
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
  category: NotificationCategory;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  isRegistered?: boolean;
};

/**
 * Delivers a notification on every channel the recipient is eligible for and
 * has not opted out of. Security alerts always go through.
 */
export async function notify(input: NotifyInput): Promise<void> {
  let email = input.email ?? null;
  let phone = input.phone ?? null;
  let prefs: unknown = null;
  const isRegistered = input.isRegistered ?? Boolean(input.userId);

  if (input.userId) {
    const user = await prisma.user
      .findUnique({
        where: { id: input.userId },
        select: { email: true, phone: true, notificationPrefs: true },
      })
      .catch(() => null);
    if (user) {
      prefs = user.notificationPrefs;
      email = email ?? user.email;
      phone = phone ?? user.phone;
    }
  }

  const channels = resolveChannels(prefs, input.category, {
    hasEmail: Boolean(email),
    hasPhone: Boolean(phone),
    isRegistered,
  });

  for (const channel of channels) {
    const sentAt = new Date();
    if (channel === "inApp") {
      await prisma.notification
        .create({
          data: {
            userId: input.userId ?? null,
            email,
            phone,
            channel: "IN_APP",
            type: input.type,
            title: input.title,
            body: input.body,
            data: (input.data ?? {}) as object,
            sentAt,
          },
        })
        .catch(() => undefined);
      continue;
    }
    if (channel === "email" && email) {
      await sendEmail(
        email,
        `${input.title} — ShopKart`,
        `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
          <h2 style="color:#ea580c;margin:0 0 12px">ShopKart</h2>
          <h3 style="margin:0 0 8px">${escapeHtml(input.title)}</h3>
          <p style="white-space:pre-line;color:#334155">${escapeHtml(input.body)}</p>
        </div>`,
        input.body,
      ).catch(() => undefined);
      await prisma.notification
        .create({
          data: {
            userId: input.userId ?? null,
            email,
            phone,
            channel: "EMAIL",
            type: input.type,
            title: input.title,
            body: input.body,
            data: (input.data ?? {}) as object,
            sentAt,
          },
        })
        .catch(() => undefined);
      continue;
    }
    if (channel === "sms" && phone) {
      await sendSms(phone, `${input.title}: ${input.body}`.slice(0, 300)).catch(() => undefined);
      await prisma.notification
        .create({
          data: {
            userId: input.userId ?? null,
            email,
            phone,
            channel: "SMS",
            type: input.type,
            title: input.title,
            body: input.body,
            data: (input.data ?? {}) as object,
            sentAt,
          },
        })
        .catch(() => undefined);
    }
  }
}

export async function listNotifications(userId: string, options: { unreadOnly?: boolean; take?: number } = {}) {
  const items = await prisma.notification.findMany({
    where: {
      userId,
      channel: "IN_APP",
      ...(options.unreadOnly ? { readAt: null } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(options.take ?? 100, 200),
  });
  const unread = await prisma.notification.count({
    where: { userId, channel: "IN_APP", readAt: null },
  });
  return {
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      data: n.data,
      readAt: n.readAt,
      createdAt: n.createdAt,
    })),
    unreadCount: unread,
  };
}

export async function markNotificationRead(userId: string, id: string) {
  const notification = await prisma.notification.findFirst({
    where: { id, userId, channel: "IN_APP" },
  });
  if (!notification) {
    return { updated: false };
  }
  if (!notification.readAt) {
    await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
  return { updated: true };
}

export async function markAllNotificationsRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, channel: "IN_APP", readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}

export async function notifyAdmins(input: {
  category: NotificationCategory;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  const staff = await prisma.userRole.findMany({
    where: { role: { code: { in: ["ADMINISTRATOR", "SUPER_ADMIN", "CUSTOMER_SUPPORT_AGENT", "FINANCE_OFFICER", "INVENTORY_MANAGER"] } } },
    select: { userId: true },
  });
  const unique = Array.from(new Set(staff.map((s) => s.userId)));
  await Promise.all(
    unique.map((userId) =>
      notify({ userId, category: input.category, type: input.type, title: input.title, body: input.body, data: input.data }),
    ),
  );
}
