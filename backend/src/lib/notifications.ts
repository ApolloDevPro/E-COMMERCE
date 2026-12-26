export type NotificationCategory =
  | "orderUpdates"
  | "promotions"
  | "wishlistAlerts"
  | "security"
  | "support";

export type NotificationChannelName = "email" | "sms" | "inApp";

type ChannelPrefs = Partial<Record<NotificationCategory, boolean>>;
export type NotificationPrefs = Partial<Record<NotificationChannelName, ChannelPrefs>>;

const DEFAULT_BY_CATEGORY: Record<NotificationCategory, boolean> = {
  orderUpdates: true,
  promotions: false,
  wishlistAlerts: true,
  security: true,
  support: true,
};

export function isChannelEnabled(
  prefs: unknown,
  channel: NotificationChannelName,
  category: NotificationCategory,
): boolean {
  // Essential security messages can never be turned off.
  if (category === "security") return true;
  const root = (prefs ?? {}) as NotificationPrefs;
  const channelPrefs = root[channel];
  if (channelPrefs && typeof channelPrefs[category] === "boolean") {
    return Boolean(channelPrefs[category]);
  }
  return DEFAULT_BY_CATEGORY[category];
}

export function resolveChannels(
  prefs: unknown,
  category: NotificationCategory,
  context: { hasEmail: boolean; hasPhone: boolean; isRegistered: boolean },
): NotificationChannelName[] {
  const channels: NotificationChannelName[] = [];
  if (context.isRegistered && isChannelEnabled(prefs, "inApp", category)) {
    channels.push("inApp");
  }
  if (context.hasEmail && isChannelEnabled(prefs, "email", category)) {
    channels.push("email");
  }
  if (context.hasPhone && isChannelEnabled(prefs, "sms", category)) {
    channels.push("sms");
  }
  return channels;
}

export function unreadCount(notifications: Array<{ readAt: Date | null }>): number {
  return notifications.reduce((sum, n) => (n.readAt ? sum : sum + 1), 0);
}

export function buildNotificationTitle(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
