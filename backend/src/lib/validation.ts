import { z } from "zod";

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "1234567890",
  "123456789",
  "qwertyuiop",
  "qwerty123",
  "letmein123",
  "welcome123",
  "admin12345",
  "iloveyou123",
  "123456789a",
  "shopkart2026",
  "shopkart123",
]);

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function normalizePhone(input: string): string | null {
  const cleaned = input.trim().replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return null;
  let digits = cleaned;
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (!digits.startsWith("+")) {
    if (digits.startsWith("0")) digits = `+256${digits.slice(1)}`;
    else if (digits.startsWith("256")) digits = `+${digits}`;
    else digits = `+${digits}`;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(digits)) return null;
  return digits;
}

export type PasswordContext = {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
};

export function validatePasswordStrength(
  password: string,
  context: PasswordContext = {},
): string[] {
  const problems: string[] = [];
  if (password.length < 10) {
    problems.push("Password must be at least 10 characters long.");
  }
  if (password.length > 128) {
    problems.push("Password must be at most 128 characters long.");
  }
  if (!/[a-z]/.test(password)) problems.push("Add at least one lowercase letter.");
  if (!/[A-Z]/.test(password)) problems.push("Add at least one uppercase letter.");
  if (!/\d/.test(password)) problems.push("Add at least one number.");
  if (!/[^A-Za-z0-9]/.test(password)) {
    problems.push("Add at least one symbol (for example ! or #).");
  }

  const lower = password.toLowerCase().trim();
  if (COMMON_PASSWORDS.has(lower)) {
    problems.push("This password is too common; choose something less predictable.");
  }
  const sequences = [
    "abcdefghij",
    "1234567890",
    "qwertyuiop",
    "0987654321",
  ];
  if (sequences.some((seq) => lower.includes(seq))) {
    problems.push("Avoid common sequences such as 1234567890 or qwerty.");
  }

  const nameParts = (context.fullName ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part.length >= 3);
  if (nameParts.some((part) => lower.includes(part))) {
    problems.push("Do not include your name in your password.");
  }
  const emailLocal = context.email?.split("@")[0]?.toLowerCase();
  if (emailLocal && emailLocal.length >= 3 && lower.includes(emailLocal)) {
    problems.push("Do not include your email address in your password.");
  }
  const phoneDigits = (context.phone ?? "").replace(/\D/g, "");
  if (phoneDigits.length >= 6) {
    const tail = phoneDigits.slice(-6);
    if (lower.replace(/[^0-9]/g, "").includes(tail)) {
      problems.push("Do not include your phone number in your password.");
    }
  }
  return problems;
}

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address")
  .max(254)
  .transform(normalizeEmail);

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number")
  .max(24)
  .transform((value, ctx) => {
    const normalized = normalizePhone(value);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid phone number" });
      return z.NEVER;
    }
    return normalized;
  });

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");
