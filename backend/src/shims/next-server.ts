import { serializeCookie, type CookieOptions } from "./next-headers";

export type NextRequest = Request & {
  nextUrl: URL;
  cookies: { get(name: string): { name: string; value: string } | undefined };
};

class ResponseCookies {
  constructor(private readonly response: NextResponse) {}

  set(name: string, value: string, options: CookieOptions = {}): void {
    this.response.headers.append("Set-Cookie", serializeCookie(name, value, options));
  }

  delete(name: string): void {
    this.set(name, "", { maxAge: 0, path: "/" });
  }
}

export class NextResponse extends Response {
  cookies: ResponseCookies;

  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init);
    this.cookies = new ResponseCookies(this);
  }

  static json(data: unknown, init: ResponseInit = {}): NextResponse {
    const headers = new Headers(init.headers);
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json; charset=utf-8");
    }
    return new NextResponse(JSON.stringify(data), { ...init, headers });
  }
}
