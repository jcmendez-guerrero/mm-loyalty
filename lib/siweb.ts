import { pool, addMovement } from "./db.ts";
import { cardNumbersIn, ticketCredit, type TicketLine } from "./points.ts";

// Schema per SIWEB360 public API spec (inferred from examples): tickets carry no contact,
// so members are matched by the card number written into `observaciones` at the till.
type Ticket = { id: number; numero: string; fecha: string; estado: string; total: number; observaciones: string | null };
type TicketDetail = Ticket & { items?: TicketLine[] };

const api = async <T>(path: string, params: Record<string, string> = {}): Promise<T> => {
  const url = new URL(path, process.env.SIWEB360_API_URL ?? "https://app.siweb360.com");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.SIWEB360_API_TOKEN}` } });
  if (!res.ok) throw new Error(`SIWEB360 ${path} ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { success: boolean; data: T };
  if (!body.success) throw new Error(`SIWEB360 ${path} returned success=false`);
  return body.data;
};

const groomingKeywords = () =>
  (process.env.GROOMING_KEYWORDS ?? "peluqueria,grooming,bano,corte de pelo").split(",").map((s) => s.trim());

const euros = (cents: number) => (cents / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

const PAGE = 1000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type SyncResult = { tickets: number; awarded: number; reversed: number; unmatched: string[] };

/** Imports POS tickets since the last run (re-reads the last day; movements are idempotent). */
export async function syncTickets(): Promise<SyncResult> {
  const state = await pool.query<{ value: string }>("select value from sync_state where key = 'tickets_from'");
  const from = state.rows[0]?.value ?? isoDay(Date.now() - 30 * 864e5);
  // One request per day, so a long outage can't push tickets past the API's page limit unseen.
  const tickets: Ticket[] = [];
  for (let day = from; day <= isoDay(Date.now()); day = isoDay(Date.parse(day) + 864e5)) {
    const page = await api<Ticket[]>("/api/public/tickets", { fecha_desde: day, fecha_hasta: day, limit: String(PAGE) });
    if (page.length >= PAGE) throw new Error(`SIWEB360 returned ${PAGE} tickets for ${day}; some may be missing`);
    tickets.push(...page);
  }
  const r: SyncResult = { tickets: tickets.length, awarded: 0, reversed: 0, unmatched: [] };

  for (const t of tickets) {
    const card = cardNumbersIn(t.observaciones)[0];
    if (!card) continue;
    const m = await pool.query<{ id: number }>("select id from members where card_number = $1", [card]);
    if (!m.rows[0]) { r.unmatched.push(`${t.numero}: ${card}`); continue; }
    const key = `ticket:${t.id}`;
    const prev = await pool.query<{ value_cents: number }>("select value_cents from movements where source_key = $1", [key]);

    if (t.estado === "Pagado" && !prev.rows[0]) {
      // Line items are only on the detail endpoint; fetched once per new tagged ticket.
      const d = await api<TicketDetail>(`/api/public/tickets/${t.id}`);
      const c = ticketCredit(d.total, d.items ?? [], groomingKeywords());
      if (c.valueCents <= 0) continue;
      const what = [c.euroCents && euros(c.euroCents), c.grooming && `${c.grooming} peluquería`].filter(Boolean).join(" + ");
      if (await addMovement(m.rows[0].id, c.valueCents, `Ticket ${t.numero} · ${what}`, key)) r.awarded++;
    } else if (t.estado === "Cancelado" && prev.rows[0]) {
      if (await addMovement(m.rows[0].id, -prev.rows[0].value_cents, `Anulado ${t.numero}`, `${key}:cancel`)) r.reversed++;
    }
  }
  // Next run re-reads from yesterday to catch late edits/cancellations.
  await pool.query(
    `insert into sync_state (key, value) values ('tickets_from', $1)
     on conflict (key) do update set value = excluded.value`,
    [isoDay(Date.now() - 864e5)],
  );
  return r;
}
