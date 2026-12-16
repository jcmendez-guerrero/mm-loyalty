import { sign } from "node:crypto";
import { nextTier } from "./points";

// Google Wallet loyalty pass: one class (the programme) + one object per member.
// Docs: https://developers.google.com/wallet/retail/loyalty-cards

type ServiceAccount = { client_email: string; private_key: string };

const env = () => {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID;
  const key = process.env.GOOGLE_WALLET_SA_KEY;
  if (!issuerId || !key) return null;
  return { issuerId, sa: JSON.parse(key) as ServiceAccount };
};

export const walletEnabled = () => env() !== null;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

function signJwt(claims: object, sa: ServiceAccount): string {
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64(claims)}`;
  return `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url")}`;
}

const classId = (issuerId: string) => `${issuerId}.mm_loyalty`;
const objectId = (issuerId: string, card: string) => `${issuerId}.member_${card}`;

function loyaltyClass(issuerId: string) {
  return {
    id: classId(issuerId),
    issuerName: process.env.GOOGLE_WALLET_PROGRAM_NAME ?? "Loyalty",
    programName: process.env.GOOGLE_WALLET_PROGRAM_NAME ?? "Loyalty",
    // Wallet crops the logo to a circle: use the square padded version.
    programLogo: { sourceUri: { uri: process.env.GOOGLE_WALLET_LOGO_URL ?? `${process.env.PUBLIC_ORIGIN}/wallet-logo.png` } },
    hexBackgroundColor: process.env.GOOGLE_WALLET_COLOR ?? "#004c62",
    reviewStatus: "UNDER_REVIEW",
  };
}

function balanceFields(points: number) {
  const next = nextTier(points);
  return {
    loyaltyPoints: { label: "Puntos", balance: { int: points } },
    secondaryLoyaltyPoints: {
      label: "Próxima recompensa",
      balance: { string: next ? `${next.label} a ${next.tier} pts` : "¡Peluquería gratis lista!" },
    },
  };
}

/** "Add to Google Wallet" URL. The class is created on first save if it doesn't exist yet. */
export function saveToWalletUrl(m: { card_number: string; name: string; points: number }): string | null {
  const e = env();
  if (!e) return null;
  const obj = {
    id: objectId(e.issuerId, m.card_number),
    classId: classId(e.issuerId),
    state: "ACTIVE",
    accountId: m.card_number,
    accountName: m.name,
    ...balanceFields(m.points),
    // Cashier scans this into the POS ticket note; the sync matches it.
    barcode: { type: "QR_CODE", value: m.card_number, alternateText: m.card_number },
  };
  const jwt = signJwt(
    {
      iss: e.sa.client_email,
      aud: "google",
      typ: "savetowallet",
      origins: [process.env.PUBLIC_ORIGIN ?? "http://localhost:3000"],
      payload: { loyaltyClasses: [loyaltyClass(e.issuerId)], loyaltyObjects: [obj] },
    },
    e.sa,
  );
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

let cached: { token: string; exp: number } | undefined;
async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp > now + 60) return cached.token;
  const assertion = signJwt(
    {
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    },
    sa,
  );
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`Google token ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}

/** Push the new balance to a saved pass. A 404 just means the member never saved it. */
export async function updateWalletPoints({ card_number: card, points }: { card_number: string; points: number }): Promise<void> {
  const e = env();
  if (!e) return;
  const res = await fetch(
    `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${objectId(e.issuerId, card)}`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await accessToken(e.sa)}`, "Content-Type": "application/json" },
      body: JSON.stringify(balanceFields(points)),
    },
  );
  if (!res.ok && res.status !== 404) throw new Error(`Wallet PATCH ${res.status}: ${await res.text()}`);
}
