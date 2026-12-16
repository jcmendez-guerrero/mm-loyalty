import { Pool, type PoolClient } from "pg";
import { updateWalletPoints } from "./wallet.ts";
import { CYCLE_POINTS, POINT_CENTS, tiersReached } from "./points.ts";

const g = globalThis as unknown as { pool?: Pool };
// Reuse one pool across Next dev hot reloads.
export const pool = (g.pool ??= new Pool({ connectionString: process.env.DATABASE_URL }));

export type Member = {
  id: number; card_number: string; name: string; email: string; phone: string | null;
  value_cents: number; points: number; cycle: number; created_at: Date;
};
export type Movement = { id: number; value_cents: number; reason: string; source_key: string | null; created_at: Date };
export type Reward = { id: number; tier: number; cycle: number; unlocked_at: Date; redeemed_at: Date | null };

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

/** Unlock rewards for tiers reached; drop unredeemed ones no longer reached (after a reversal). */
async function syncRewards(c: PoolClient, m: { id: number; points: number; cycle: number }) {
  const reached = tiersReached(m.points);
  await c.query(
    `insert into rewards (member_id, cycle, tier) select $1, $2, unnest($3::int[]) on conflict do nothing`,
    [m.id, m.cycle, reached],
  );
  await c.query(
    `delete from rewards where member_id = $1 and cycle = $2 and redeemed_at is null and not (tier = any($3::int[]))`,
    [m.id, m.cycle, reached],
  );
}

const pushWallet = (m: { card_number: string; points: number }) =>
  updateWalletPoints(m).catch((e) => console.error("wallet update failed", m.card_number, e)); // ledger is saved; wallet catches up on next change

type Row = { id: number; card_number: string; points: number; cycle: number };

/**
 * Records a credit movement (2000 cents = 1 point) and updates the balance atomically.
 * The balance never goes below 0 (a reversal after rewards were used just empties the cycle).
 * Returns false when sourceKey was already applied (idempotent re-sync).
 */
export async function addMovement(
  memberId: number, valueCents: number, reason: string, sourceKey: string | null = null,
): Promise<boolean> {
  const m = await tx(async (c) => {
    const ins = await c.query(
      `insert into movements (member_id, value_cents, reason, source_key) values ($1,$2,$3,$4)
       on conflict (source_key) do nothing returning id`,
      [memberId, valueCents, reason, sourceKey],
    );
    if (!ins.rowCount) return null;
    const up = await c.query<Row>(
      `update members set value_cents = greatest(0, value_cents + $2) where id = $1
       returning id, card_number, points, cycle`,
      [memberId, valueCents],
    );
    await syncRewards(c, up.rows[0]);
    return up.rows[0];
  });
  if (!m) return false;
  await pushWallet(m);
  return true;
}

/**
 * Marks a reward used at the till. Redeeming the last tier spends 10 points and starts a new cycle.
 * Returns false if the reward is not open (already used, or from an old cycle).
 */
export async function redeemReward(memberId: number, rewardId: number): Promise<boolean> {
  const m = await tx(async (c) => {
    const r = await c.query<{ tier: number }>(
      `update rewards set redeemed_at = now()
       where id = $1 and member_id = $2 and redeemed_at is null
         and cycle = (select cycle from members where id = $2)
       returning tier`,
      [rewardId, memberId],
    );
    if (!r.rows[0]) return false;
    if (r.rows[0].tier !== CYCLE_POINTS) return true;
    // Points above 10 carry into the new cycle.
    const spent = CYCLE_POINTS * POINT_CENTS;
    await c.query(
      `insert into movements (member_id, value_cents, reason) values ($1, $2, 'Peluquería gratis canjeada · nuevo ciclo')`,
      [memberId, -spent],
    );
    const up = await c.query<Row>(
      `update members set value_cents = value_cents - $2, cycle = cycle + 1 where id = $1
       returning id, card_number, points, cycle`,
      [memberId, spent],
    );
    await syncRewards(c, up.rows[0]);
    return up.rows[0];
  });
  if (typeof m === "object") await pushWallet(m);
  return m !== false;
}
