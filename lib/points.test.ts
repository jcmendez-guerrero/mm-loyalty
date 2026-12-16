import { test } from "node:test";
import assert from "node:assert/strict";
import { cardNumbersIn, ticketCredit, tiersReached, nextTier, POINT_CENTS } from "./points.ts";

const KW = ["peluqueria", "grooming"];

test("finds card numbers in ticket notes", () => {
  assert.deepEqual(cardNumbersIn("cliente mm000042 pago tarjeta"), ["MM000042"]);
  assert.deepEqual(cardNumbersIn("MM000001 MM000001"), ["MM000001"]);
  assert.deepEqual(cardNumbersIn("XMM0000011"), []);
  assert.deepEqual(cardNumbersIn(null), []);
});

test("products count in euros incl. VAT", () => {
  const c = ticketCredit(24.2, [{ nombre: "Pienso", cantidad: 1, subtotal: 20 }], KW);
  assert.deepEqual(c, { euroCents: 2420, grooming: 0, valueCents: 2420 });
});

test("grooming = 1 point per unit and its price is excluded (accent-insensitive)", () => {
  const c = ticketCredit(60.5, [
    { nombre: "Peluquería perro mediano", cantidad: 1, subtotal: 40 },
    { nombre: "Champú", cantidad: 1, subtotal: 10 },
  ], KW);
  assert.equal(c.grooming, 1);
  assert.equal(c.euroCents, 1210); // 60.50 * 10/50
  assert.equal(c.valueCents, 1210 + POINT_CENTS);
});

test("free grooming (redeemed reward) earns nothing", () => {
  const c = ticketCredit(0, [{ nombre: "Peluquería", cantidad: 1, subtotal: 0 }], KW);
  assert.equal(c.valueCents, 0);
});

test("no lines: whole total counts", () => {
  assert.equal(ticketCredit(19.99, [], KW).euroCents, 1999);
});

test("reward ladder", () => {
  assert.deepEqual(tiersReached(2), []);
  assert.deepEqual(tiersReached(5), [3, 5]);
  assert.deepEqual(tiersReached(12), [3, 5, 8, 10]);
  assert.equal(nextTier(4)?.tier, 5);
  assert.equal(nextTier(10), null);
});
