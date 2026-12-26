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

const SEQUENCES = ["abcdefghij", "1234567890", "qwertyuiop", "0987654321"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string): boolean {
  const trimmed = input.trim();
  return trimmed.length > 0 && trimmed.length <= 254 && EMAIL_RE.test(trimmed);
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
  if (SEQUENCES.some((seq) => lower.includes(seq))) {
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

export function getPasswordChecklist(password: string) {
  return [
    { key: "length", label: "At least 10 characters", met: password.length >= 10 },
    { key: "upper", label: "One uppercase letter", met: /[A-Z]/.test(password) },
    { key: "lower", label: "One lowercase letter", met: /[a-z]/.test(password) },
    { key: "number", label: "One number", met: /\d/.test(password) },
    { key: "symbol", label: "One symbol (e.g. ! or #)", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function validateIdentifier(input: string): string | null {
  const identifier = input.trim();
  if (!identifier) {
    return "Enter your email address or phone number.";
  }
  if (identifier.length > 254) {
    return "Email or phone number is too long.";
  }
  if (identifier.includes("@")) {
    if (!isValidEmail(identifier)) {
      return "Enter a valid email address.";
    }
    return null;
  }
  if (identifier.length < 7 || !normalizePhone(identifier)) {
    return "Enter a valid email address or phone number (e.g. 07XXXXXXXX).";
  }
  return null;
}

export type LoginFieldErrors = Partial<Record<"identifier" | "password", string>>;

export function validateLoginFields(input: {
  identifier: string;
  password: string;
}): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const identifierError = validateIdentifier(input.identifier);
  if (identifierError) {
    errors.identifier = identifierError;
  }

  if (!input.password) {
    errors.password = "Enter your password.";
  }

  return errors;
}

export function validateTwoFactorCode(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return "Enter your verification code.";
  if (!/^\d{4,12}$/.test(trimmed)) return "Enter the numeric 6-digit verification code.";
  return null;
}

export type RegisterFormValues = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
};

export type RegisterFieldErrors = Partial<
  Record<keyof RegisterFormValues, string>
>;

export function validateRegisterFields(
  values: RegisterFormValues,
): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();

  if (!fullName) {
    errors.fullName = "Enter your full name.";
  } else if (fullName.length < 2) {
    errors.fullName = "Full name must be at least 2 characters.";
  } else if (fullName.length > 120) {
    errors.fullName = "Full name must be at most 120 characters.";
  }

  const normalizedEmail = email ? normalizeEmail(email) : null;
  const normalizedPhone = phone ? normalizePhone(phone) : null;

  if (!email && !phone) {
    errors.email = "Enter an email address or a phone number.";
    errors.phone = "Enter a phone number or an email address.";
  } else {
    if (email && !isValidEmail(email)) {
      errors.email = "Enter a valid email address.";
    }
    if (phone && (phone.length < 7 || phone.length > 24 || !normalizedPhone)) {
      errors.phone = "Enter a valid phone number (e.g. 07XXXXXXXX).";
    }
  }

  if (!values.password) {
    errors.password = "Enter a password.";
  } else {
    const problems = validatePasswordStrength(values.password, {
      email: normalizedEmail,
      phone: normalizedPhone,
      fullName,
    });
    if (problems.length > 0) {
      errors.password = problems[0];
    }
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Confirm your password.";
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (!values.acceptTerms) {
    errors.acceptTerms = "You must accept the terms and conditions.";
  }

  return errors;
}
