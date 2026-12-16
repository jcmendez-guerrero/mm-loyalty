import { NextResponse, type NextRequest } from "next/server";

// Everything except the public join page and the cron endpoint needs the admin password.
export function middleware(req: NextRequest) {
  const pw = process.env.ADMIN_PASSWORD;
  const [scheme, value] = (req.headers.get("authorization") ?? "").split(" ");
  if (pw && scheme === "Basic" && value && atob(value) === `admin:${pw}`) return NextResponse.next();
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="mm-loyalty"' },
  });
}

export const config = { matcher: ["/((?!join|api/sync|_next|favicon.ico).*)"] };
