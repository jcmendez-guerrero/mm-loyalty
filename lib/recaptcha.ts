// reCAPTCHA v3 server check. Add this site's domain to the existing key in the reCAPTCHA admin console.
export async function verifyRecaptcha(token: string, action: string): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    // shortcut: no secret = check skipped so local dev works; always set it in production.
    if (process.env.NODE_ENV === "production") throw new Error("RECAPTCHA_SECRET_KEY is not set");
    return true;
  }
  if (!token) return false;
  const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token }),
  });
  if (!res.ok) return false;
  const r = (await res.json()) as { success: boolean; score?: number; action?: string };
  return r.success && r.action === action && (r.score ?? 0) >= Number(process.env.RECAPTCHA_MIN_SCORE ?? 0.5);
}
