import { AsyncLocalStorage } from "node:async_hooks";

export type CookieOptions = {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
};

export type PendingCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};

export type RequestCookieState = {
  cookies: Map<string, string>;
  responseCookies: PendingCookie[];
};

export const requestCookieStorage = new AsyncLocalStorage<RequestCookieState>();

export function serializeCookie(
  name: string,
  value: string,
  options: CookieOptions = {},
): string {
  let out = `${name}=${value}`;
  if (options.maxAge !== undefined) out += `; Max-Age=${Math.floor(options.maxAge)}`;
  if (options.expires) out += `; Expires=${options.expires.toUTCString()}`;
  if (options.path) out += `; Path=${options.path}`;
  if (options.domain) out += `; Domain=${options.domain}`;
  if (options.httpOnly) out += "; HttpOnly";
  if (options.secure) out += "; Secure";
  if (options.sameSite) {
    const sameSite =
      options.sameSite === true
        ? "Strict"
        : options.sameSite === "lax"
          ? "Lax"
          : options.sameSite === "strict"
            ? "Strict"
            : "None";
    out += `; SameSite=${sameSite}`;
  }
  return out;
}

export async function cookies(): Promise<{
  get(name: string): { name: string; value: string } | undefined;
  getAll(): Array<{ name: string; value: string }>;
  has(name: string): boolean;
  set(name: string, value: string, options?: CookieOptions): void;
  delete(name: string): void;
}> {
  const state = requestCookieStorage.getStore();
  if (!state) {
    throw new Error("cookies() can only be called during a request");
  }
  return {
    get(name: string) {
      const value = state.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    getAll() {
      return Array.from(state.cookies, ([name, value]) => ({ name, value }));
    },
    has(name: string) {
      return state.cookies.has(name);
    },
    set(name: string, value: string, options?: CookieOptions) {
      state.cookies.set(name, value);
      state.responseCookies.push({ name, value, options: options ?? {} });
    },
    delete(name: string) {
      state.cookies.delete(name);
      state.responseCookies.push({ name, value: "", options: { maxAge: 0, path: "/" } });
    },
  };
}
