import nodemailer from "nodemailer";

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
  try {
    await transport.sendMail({
      from: process.env.EMAIL_FROM ?? `"ShopKart" <noreply@shopkart.ug>`,
      to,
      subject,
      html,
      text,
    });
  } catch (err) {
    console.error("[notify:email] Failed to send email", err);
  }
}

export async function sendSms(to: string, message: string): Promise<void> {
  const apiKey = process.env.AT_API_KEY;
  const username = process.env.AT_USERNAME ?? "sandbox";
  const senderId = process.env.AT_SENDER_ID ?? "ShopKart";
  if (!apiKey) {
    console.info(`[notify:sms] To: ${to} | Message: ${message}`);
    return;
  }
  try {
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
      console.error("[notify:sms] Africa's Talking error", res.status, text);
    }
  } catch (err) {
    console.error("[notify:sms] Failed to send SMS", err);
  }
}
