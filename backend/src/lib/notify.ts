import nodemailer from "nodemailer";

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 400;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(
  label: string,
  task: () => Promise<T>,
): Promise<boolean> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      await task();
      return true;
    } catch (err) {
      lastError = err;
      console.warn(`[notify:${label}] attempt ${attempt}/${MAX_ATTEMPTS} failed`);
      if (attempt < MAX_ATTEMPTS) await delay(RETRY_DELAY_MS * attempt);
    }
  }
  console.error(`[notify:${label}] giving up after ${MAX_ATTEMPTS} attempts`, lastError);
  return false;
}

function emailTransport() {
  const host = process.env.EMAIL_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port: Number(process.env.EMAIL_PORT ?? "587"),
    secure: process.env.EMAIL_SECURE === "true",
    auth: {
      user: process.env.EMAIL_USER ?? "",
      pass: process.env.EMAIL_PASS ?? "",
    },
  });
}

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<void> {
  const transport = emailTransport();
  if (!transport) {
    console.info(`[notify:email] To: ${to} | Subject: ${subject}\n${text}`);
    return;
  }
  await withRetry("email", () =>
    transport.sendMail({
      from: process.env.EMAIL_FROM ?? `"ShopKart" <noreply@shopkart.ug>`,
      to,
      subject,
      html,
      text,
    }),
  );
}

export async function sendSms(to: string, message: string): Promise<void> {
  const apiKey = process.env.AT_API_KEY;
  const username = process.env.AT_USERNAME ?? "sandbox";
  const senderId = process.env.AT_SENDER_ID ?? "ShopKart";
  if (!apiKey) {
    console.info(`[notify:sms] To: ${to} | Message: ${message}`);
    return;
  }
  await withRetry("sms", async () => {
    const body = new URLSearchParams({
      username,
      to,
      message,
      from: senderId,
    });
    const res = await fetch("https://api.africastalking.com/version1/messaging", {
      method: "POST",
      headers: {
        Accept: "application/json",
        apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Africa's Talking ${res.status}: ${text}`);
    }
  });
}
