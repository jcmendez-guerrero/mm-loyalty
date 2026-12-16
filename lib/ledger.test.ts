// Ledger + POS sync against a real Postgres. Runs only when DATABASE_URL_TEST is set,
// and wipes that database's loyalty tables, so point it at a throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";

const DB = process.env.DATABASE_URL_TEST;
const today = new Date().toISOString().slice(0, 10);

// Fake SIWEB360: today's tickets; TKT-4 turns "Cancelado" from the 2nd list call on.
let listCalls = 0;
let fullPage = false;
const T: Record<number, object> = {
  1: { id: 1, numero: "TKT-1", estado: "Pagado", total: 30.25, observaciones: "MM000001", items: [{ nombre: "Pienso", cantidad: 1, subtotal: 25 }] },
  2: { id: 2, numero: "TKT-2", estado: "Pagado", total: 60.5, observaciones: "socio mm000001", items: [{ nombre: "Peluquería perro", cantidad: 1, subtotal: 40 }, { nombre: "Champú", cantidad: 1, subtotal: 10 }] },
  4: { id: 4, numero: "TKT-4", estado: "Pagado", total: 40, observaciones: "MM000001", items: [{ nombre: "Correa", cantidad: 1, subtotal: 33.06 }] },
  5: { id: 5, numero: "TKT-5", estado: "Pagado", total: 0, observaciones: "MM000001", items: [{ nombre: "Baño y peluquería", cantidad: 1, subtotal: 0 }] },
};
const stub = http.createServer((req, res) => {
  const url = new URL(req.url!, "http://x");
  res.setHeader("content-type", "application/json");
  const detail = url.pathname.match(/^\/api\/public\/tickets\/(\d+)$/);
  if (detail) return res.end(JSON.stringify({ success: true, data: { ...T[+detail[1]], fecha: today } }));
  if (url.searchParams.get("fecha_desde") !== today) return res.end(JSON.stringify({ success: true, data: [] }));
  if (fullPage) return res.end(JSON.stringify({ success: true, data: Array.from({ length: 1000 }, (_, i) => ({ id: 10_000 + i, estado: "Pagado", total: 1, observaciones: null })) }));
  listCalls++;
  const list = Object.values(T).map((t: any) => ({ ...t, items: undefined, fecha: today, estado: t.id === 4 && listCalls > 1 ? "Cancelado" : t.estado }));
  res.end(JSON.stringify({ success: true, data: list }));
});

let db: typeof import("./db.ts"), siweb: typeof import("./siweb.ts");
const state = async () =>
  (await db.pool.query(`select m.points, m.value_cents, m.cycle,
     array(select tier from rewards r where r.member_id = m.id and r.cycle = m.cycle and r.redeemed_at is null order by tier) open
     from members m where id = 1`)).rows[0];

before(async () => {
  if (!DB) return;
  await new Promise<void>((ok) => stub.listen(0, ok));
  process.env.DATABASE_URL = DB;
  process.env.SIWEB360_API_URL = `http://localhost:${(stub.address() as AddressInfo).port}`;
  delete process.env.GOOGLE_WALLET_ISSUER_ID;
  db = await import("./db.ts");
  siweb = await import("./siweb.ts");
  await db.pool.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await db.pool.query("truncate members, movements, rewards, sync_state restart identity cascade; alter sequence card_seq restart");
  await db.pool.query("insert into members (name, email, terms_accepted_at) values ('Ana', 'ana@example.test', now())");
});

after(async () => {
  if (!DB) return;
  stub.close();
  await db.pool.end();
});

test("sync awards, reverses cancellations and is idempotent", { skip: !DB }, async () => {
  assert.equal((await siweb.syncTickets()).awarded, 3); // TKT-5 (free grooming) earns nothing
  // 30.25 € + (12.10 € + 1 grooming) + 40 € = 82.35 € + 1 grooming pt = 10235 cents -> 5 pts, 2.35 € carried
  assert.deepEqual(await state(), { points: 5, value_cents: 10235, cycle: 1, open: [3, 5] });

  assert.equal((await siweb.syncTickets()).reversed, 1); // TKT-4 cancelled
  assert.deepEqual(await state(), { points: 3, value_cents: 6235, cycle: 1, open: [3] });

  const again = await siweb.syncTickets();
  assert.deepEqual([again.awarded, again.reversed], [0, 0]);
  assert.equal((await state()).value_cents, 6235);
});

test("rewards redeem once and free grooming starts a new cycle", { skip: !DB }, async () => {
  await db.addMovement(1, 7 * 2000, "test");
  assert.deepEqual((await state()).open, [3, 5, 8, 10]);
  const id = async (tier: number) => (await db.pool.query("select id from rewards where tier = $1 and redeemed_at is null", [tier])).rows[0].id;

  const five = await id(3);
  assert.equal(await db.redeemReward(1, five), true);
  assert.equal(await db.redeemReward(1, five), false); // double click is a no-op

  assert.equal(await db.redeemReward(1, await id(10)), true);
  assert.deepEqual(await state(), { points: 0, value_cents: 235, cycle: 2, open: [] }); // leftover euros kept
});

test("a full page for one day stops the sync without moving the start date", { skip: !DB }, async () => {
  const before = (await db.pool.query("select value from sync_state")).rows[0].value;
  fullPage = true;
  await assert.rejects(siweb.syncTickets(), /1000 tickets/);
  fullPage = false;
  assert.equal((await db.pool.query("select value from sync_state")).rows[0].value, before);
});
