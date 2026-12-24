import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emailSchema,
  normalizeEmail,
  normalizePhone,
  phoneSchema,
  slugSchema,
  validatePasswordStrength,
} from "../src/lib/validation.ts";

test("normalizeEmail trims and lowercases", () => {
  assert.equal(normalizeEmail("  John.Doe@Example.COM "), "john.doe@example.com");
});

test("normalizePhone converts Ugandan formats", () => {
  assert.equal(normalizePhone("0772123456"), "+256772123456");
  assert.equal(normalizePhone("0772 123 456"), "+256772123456");
  assert.equal(normalizePhone("256772123456"), "+256772123456");
  assert.equal(normalizePhone("+256772123456"), "+256772123456");
  assert.equal(normalizePhone("00256772123456"), "+256772123456");
  assert.equal(normalizePhone("abc"), null);
  assert.equal(normalizePhone(""), null);
});

test("phoneSchema transforms valid input and rejects invalid", () => {
  assert.equal(phoneSchema.parse("0750123456"), "+256750123456");
  assert.equal(phoneSchema.safeParse("123").success, false);
  assert.equal(emailSchema.parse(" Test@Example.com "), "test@example.com");
  assert.equal(emailSchema.safeParse("not-an-email").success, false);
});

test("slugSchema only accepts lowercase hyphenated slugs", () => {
  assert.equal(slugSchema.safeParse("electronics").success, true);
  assert.equal(slugSchema.safeParse("home-and-living").success, true);
  assert.equal(slugSchema.safeParse("Home Living").success, false);
  assert.equal(slugSchema.safeParse("-leading").success, false);
});

test("password strength rules", () => {
  assert.ok(validatePasswordStrength("short").length > 0);
  assert.ok(validatePasswordStrength("Password123456").length > 0);
  assert.deepEqual(validatePasswordStrength("Tr0ub4dor&3xKq!"), []);
});

test("password cannot contain email, phone tail, or name", () => {
  const context = { email: "amaka@example.com", phone: "+256772123456", fullName: "Amaka Okoro" };
  const problems = validatePasswordStrength("Amaka#772123456", context);
  assert.ok(problems.some((p) => p.includes("name")));
  assert.ok(problems.some((p) => p.includes("phone")));
  const emailProblems = validatePasswordStrength("X#amaka2026Z", context);
  assert.ok(emailProblems.some((p) => p.includes("email")));
});
