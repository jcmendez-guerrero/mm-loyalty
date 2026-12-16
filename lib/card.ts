import { createHmac, timingSafeEqual } from "node:crypto";

// HMAC so the public post-enrolment card page can't be enumerated by guessing card numbers.
export const cardKey = (card: string) =>
  createHmac("sha256", process.env.ADMIN_PASSWORD ?? "").update(card).digest("base64url").slice(0, 16);

export const validCardKey = (card: string, k: string | undefined) => {
  const a = Buffer.from(cardKey(card)), b = Buffer.from(k ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
};
