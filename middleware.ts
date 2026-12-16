import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/lib/auth";

// Everything except the public join page, the cron endpoint and static files needs the admin password.
export function middleware(req: NextRequest) {
  if (isAdmin(req.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="mm-loyalty"' },
  });
}

// The logos are public: the join page and Google Wallet load them. Listed by name, not "any path
// with a dot", because /members/1.0 would otherwise skip the password check.
export const config = { matcher: ["/((?!join|api/sync|_next|favicon.ico|logo.jpg|wallet-logo.png).*)"] };
