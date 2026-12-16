// Pure loyalty rules, no imports, so they can be unit-tested with node --test.

export const POINT_CENTS = 2000; // 1 point per 20 € spent (or per grooming service)

export const TIERS = [
  { tier: 3, label: "5% de descuento" },
  { tier: 5, label: "10% de descuento" },
  { tier: 8, label: "15% de descuento" },
  { tier: 10, label: "Peluquería gratis" },
] as const;
export const CYCLE_POINTS = 10; // redeeming the last tier starts a new cycle

export const CARD_RE = /\bMM\d{6}\b/g;

/** Card numbers the cashier scanned/typed into a ticket's observaciones. */
export function cardNumbersIn(text: string | null | undefined): string[] {
  return [...new Set((text ?? "").toUpperCase().match(CARD_RE) ?? [])];
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export type TicketLine = { nombre: string; cantidad: number; subtotal: number };

/**
 * Credit a paid ticket earns: grooming lines give 1 point per unit (their price doesn't also count);
 * everything else counts in euros incl. VAT. The ticket total is split pro rata over line subtotals,
 * so VAT and global discounts are respected. Free (0 €) grooming, e.g. a redeemed reward, earns nothing.
 */
export function ticketCredit(total: number, lines: TicketLine[], groomingKeywords: string[]) {
  const kws = groomingKeywords.map(fold).filter(Boolean);
  const isGrooming = (l: TicketLine) => l.subtotal > 0 && kws.some((k) => fold(l.nombre).includes(k));
  const all = lines.reduce((s, l) => s + Math.max(0, l.subtotal), 0);
  const groomingSubtotal = lines.filter(isGrooming).reduce((s, l) => s + l.subtotal, 0);
  const grooming = lines.filter(isGrooming).reduce((s, l) => s + Math.max(1, Math.round(l.cantidad)), 0);
  const share = all > 0 ? (all - groomingSubtotal) / all : 1;
  const euroCents = Math.max(0, Math.round(total * 100 * share));
  return { euroCents, grooming, valueCents: euroCents + grooming * POINT_CENTS };
}

/** Tiers reached at this point balance (within the current cycle). */
export const tiersReached = (points: number) => TIERS.filter((t) => points >= t.tier).map((t) => t.tier);

export function nextTier(points: number) {
  return TIERS.find((t) => points < t.tier) ?? null;
}

export const tierLabel = (tier: number) => TIERS.find((t) => t.tier === tier)?.label ?? `${tier} puntos`;

export const formatPoints = (valueCents: number) =>
  (valueCents / POINT_CENTS).toLocaleString("es-ES", { maximumFractionDigits: 2 });
