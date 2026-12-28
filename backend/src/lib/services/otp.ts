import { timingSafeEqual } from "node:crypto";
import type { OtpPurpose } from "@prisma/client";
import { config } from "@/lib/config";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  generateOtpCode,
  generateToken,
  hashOtp,
  sha256,
} from "@/lib/auth/crypto";
import { sendEmail, sendSms } from "@/lib/notify";
import { buildOtpEmail, buildOtpSms } from "@/lib/notify-templates";

export type OtpChannel = "email" | "phone";

export type IssuedOtp = {
  code: string;
  token?: string;
  expiresAt: Date;
};

const PURPOSE_LABELS: Record<OtpPurpose, string> = {
  EMAIL_VERIFICATION: "verify your email address",
  PHONE_VERIFICATION: "verify your phone number",
  LOGIN: "sign in",
  TWO_FACTOR: "complete two-factor authentication",
  PASSWORD_RESET: "reset your password",
  EMAIL_CHANGE: "confirm your new email address",
  PHONE_CHANGE: "confirm your new phone number",
  GUEST_ORDER_ACCESS: "access your guest order",
  REFUND_VERIFY: "verify your refund destination",
  SELLER_PAYOUT_VERIFY: "confirm your seller payout account change",
};

export async function issueOtp(input: {
  userId?: string | null;
  identifier: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
}): Promise<IssuedOtp> {
  // Rate-limit: at most 5 OTPs per identifier+purpose in a 10-minute window.
  const windowStart = new Date(Date.now() - 10 * 60 * 1000);
  const recentCount = await prisma.otpCode.count({
    where: {
      identifier: input.identifier,
      purpose: input.purpose,
      createdAt: { gte: windowStart },
    },
  });
  if (recentCount >= config.otpMaxAttempts) {
    throw new AppError(
      "Too many codes requested. Please wait a few minutes before trying again.",
      429,
      "OTP_RATE_LIMITED",
    );
  }

  const code = generateOtpCode();
  const useToken = input.channel === "email";
  const token = useToken ? generateToken() : undefined;
  const expiresAt = new Date(Date.now() + config.otpTtlMinutes * 60 * 1000);

  await prisma.otpCode.updateMany({
    where: {
      identifier: input.identifier,
      purpose: input.purpose,
      consumedAt: null,
    },
    data: { consumedAt: new Date() },
  });

  await prisma.otpCode.create({
    data: {
      userId: input.userId ?? null,
      identifier: input.identifier,
      purpose: input.purpose,
      codeHash: hashOtp(input.identifier, input.purpose, code),
      tokenHash: token ? sha256(token) : null,
      expiresAt,
    },
  });

  deliverOtpMessage({
    identifier: input.identifier,
    channel: input.channel,
    purpose: input.purpose,
    code,
    token,
    expiresAt,
  });

  return { code, token, expiresAt };
}

function deliverOtpMessage(message: {
  identifier: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  code: string;
  token?: string;
  expiresAt: Date;
}): void {
  const expiresMinutes = Math.ceil(
    (message.expiresAt.getTime() - Date.now()) / 60000,
  );
  const ctx = {
    identifier: message.identifier,
    purpose: message.purpose,
    code: message.code,
    token: message.token,
    expiresMinutes,
  };

  if (message.channel === "email") {
    const { subject, html, text } = buildOtpEmail(ctx);
    sendEmail(message.identifier, subject, html, text).catch(() => undefined);
  } else {
    const smsText = buildOtpSms(ctx);
    sendSms(message.identifier, smsText).catch(() => undefined);
  }
}

export type VerifiedOtp = {
  id: string;
  userId: string | null;
  identifier: string;
  purpose: OtpPurpose;
};

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function verifyOtp(input: {
  identifier: string;
  purposes: OtpPurpose[];
  code?: string;
  token?: string;
  consume?: boolean;
}): Promise<VerifiedOtp> {
  if (!input.code && !input.token) {
    throw new AppError("Enter the verification code", 400, "OTP_REQUIRED");
  }

  const record = await prisma.otpCode.findFirst({
    where: {
      identifier: input.identifier,
      purpose: { in: input.purposes },
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    throw new AppError(
      "This verification code is invalid or has already been used",
      400,
      "OTP_INVALID",
    );
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      "This verification code has expired. Request a new one.",
      400,
      "OTP_EXPIRED",
    );
  }
  if (record.attempts >= config.otpMaxAttempts) {
    throw new AppError(
      "Too many incorrect attempts. Request a new code.",
      429,
      "OTP_ATTEMPTS_EXCEEDED",
    );
  }

  let valid = false;
  if (input.token && record.tokenHash) {
    valid = safeEqualHex(sha256(input.token), record.tokenHash);
  } else if (input.code) {
    const expected = hashOtp(record.identifier, record.purpose, input.code.trim());
    valid = safeEqualHex(expected, record.codeHash);
  }

  if (!valid) {
    await prisma.otpCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(
      "The verification code is incorrect",
      400,
      "OTP_INCORRECT",
    );
  }

  if (input.consume !== false) {
    await prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }

  return {
    id: record.id,
    userId: record.userId,
    identifier: record.identifier,
    purpose: record.purpose,
  };
}

export function devOtpPayload(issued: IssuedOtp): {
  devCode?: string;
  devToken?: string;
} {
  if (!config.exposeDevCodes) return {};
  return {
    devCode: issued.code,
    ...(issued.token ? { devToken: issued.token } : {}),
  };
}
