import type { OtpPurpose } from "@prisma/client";

const APP_NAME = "ShopKart";
const BASE_URL = process.env.APP_URL ?? "http://localhost:3001";

export type OtpMessageContext = {
  identifier: string;
  purpose: OtpPurpose;
  code: string;
  token?: string;
  expiresMinutes: number;
};

const PURPOSE_ACTION: Record<OtpPurpose, string> = {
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

export function buildOtpEmail(ctx: OtpMessageContext): {
  subject: string;
  html: string;
  text: string;
} {
  const action = PURPOSE_ACTION[ctx.purpose];
  const subject = `Your ${APP_NAME} verification code: ${ctx.code}`;
  const linkSection =
    ctx.token && ctx.purpose === "EMAIL_VERIFICATION"
      ? `<p>Or click this link to verify instantly:</p><p><a href="${BASE_URL}/verify?token=${ctx.token}&identifier=${encodeURIComponent(ctx.identifier)}" style="color:#ea580c">Verify my email address</a></p>`
      : ctx.token && ctx.purpose === "PASSWORD_RESET"
      ? `<p>Or click this link to reset your password:</p><p><a href="${BASE_URL}/reset-password?token=${ctx.token}&identifier=${encodeURIComponent(ctx.identifier)}" style="color:#ea580c">Reset my password</a></p>`
      : "";

  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
      <h2 style="color:#ea580c;margin:0 0 16px">${APP_NAME}</h2>
      <p>Use the code below to ${action}. It expires in ${ctx.expiresMinutes} minutes.</p>
      <div style="background:#f8fafc;border-radius:12px;padding:24px;text-align:center;margin:24px 0">
        <span style="font-size:36px;font-weight:900;letter-spacing:8px;color:#0f172a">${ctx.code}</span>
      </div>
      ${linkSection}
      <p style="color:#94a3b8;font-size:12px">If you did not request this, ignore this message. Do not share this code with anyone.</p>
    </div>
  `;
  const text = `Your ${APP_NAME} code to ${action}: ${ctx.code}\nExpires in ${ctx.expiresMinutes} minutes.\n${
    ctx.token ? `Link: ${BASE_URL}/verify?token=${ctx.token}&identifier=${encodeURIComponent(ctx.identifier)}\n` : ""
  }Do not share this code.`;
  return { subject, html, text };
}

export function buildOtpSms(ctx: OtpMessageContext): string {
  const action = PURPOSE_ACTION[ctx.purpose];
  return `${ctx.code} is your ${APP_NAME} code to ${action}. Expires in ${ctx.expiresMinutes} min. Do not share.`;
}

