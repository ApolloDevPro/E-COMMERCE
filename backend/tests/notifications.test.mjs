import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isChannelEnabled,
  resolveChannels,
  unreadCount,
} from "../src/lib/notifications.ts";

test("security notifications are always enabled on every channel", () => {
  const prefs = {
    email: { security: false },
    sms: { security: false },
    inApp: { security: false },
  };
  assert.equal(isChannelEnabled(prefs, "email", "security"), true);
  assert.equal(isChannelEnabled(prefs, "sms", "security"), true);
  assert.equal(isChannelEnabled(prefs, "inApp", "security"), true);
});

test("optional channels follow user preferences and defaults", () => {
  assert.equal(isChannelEnabled({}, "email", "orderUpdates"), true);
  assert.equal(isChannelEnabled({}, "email", "promotions"), false);
  assert.equal(isChannelEnabled({}, "sms", "wishlistAlerts"), true);
  assert.equal(
    isChannelEnabled({ email: { promotions: true } }, "email", "promotions"),
    true,
  );
  assert.equal(
    isChannelEnabled({ email: { orderUpdates: false } }, "email", "orderUpdates"),
    false,
  );
  assert.equal(
    isChannelEnabled({ inApp: { promotions: true } }, "inApp", "promotions"),
    true,
  );
});

test("resolveChannels respects contact availability and registration", () => {
  const channels = resolveChannels({}, "orderUpdates", {
    hasEmail: true,
    hasPhone: false,
    isRegistered: true,
  });
  assert.deepEqual(channels, ["inApp", "email"]);

  const guest = resolveChannels({}, "orderUpdates", {
    hasEmail: true,
    hasPhone: true,
    isRegistered: false,
  });
  assert.deepEqual(guest, ["email", "sms"]);

  const optOut = resolveChannels(
    { email: { promotions: false }, sms: { promotions: false } },
    "promotions",
    { hasEmail: true, hasPhone: true, isRegistered: true },
  );
  assert.deepEqual(optOut, []);
});

test("unreadCount counts notifications without readAt", () => {
  assert.equal(
    unreadCount([{ readAt: null }, { readAt: new Date() }, { readAt: null }]),
    2,
  );
  assert.equal(unreadCount([]), 0);
});
