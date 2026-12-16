// Shared by the middleware (edge runtime) and the admin server actions, which Next.js
// will run from any page path, so the middleware alone does not protect them.
export function isAdmin(authorization: string | null): boolean {
  const pw = process.env.ADMIN_PASSWORD;
  const [scheme, value] = (authorization ?? "").split(" ");
  if (!pw || scheme !== "Basic" || !value) return false;
  try {
    return atob(value) === `admin:${pw}`;
  } catch {
    return false; // malformed base64
  }
}
