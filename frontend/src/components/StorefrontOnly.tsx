"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const HIDDEN_PREFIXES = ["/admin", "/login", "/register"];

export default function StorefrontOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (
    pathname &&
    HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return null;
  }
  return <>{children}</>;
}
