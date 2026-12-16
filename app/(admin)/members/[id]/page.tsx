import Link from "next/link";
import { notFound } from "next/navigation";
import { pool, type Member, type Movement, type Reward } from "@/lib/db";
import { saveToWalletUrl } from "@/lib/wallet";
import { formatPoints, tierLabel } from "@/lib/points";
import { adjust, redeem } from "@/app/actions";
import { Icon, Ladder, LoyaltyCard } from "@/app/components";

export const dynamic = "force-dynamic";

export default async function MemberPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const id = Number((await params).id);
  const { error } = await searchParams;
  if (!Number.isInteger(id)) notFound();
  const m = (await pool.query<Member>("select * from members where id = $1", [id])).rows[0];
  if (!m) notFound();
  const [moves, rewards] = await Promise.all([
    pool.query<Movement>("select * from movements where member_id = $1 order by created_at desc, id desc limit 200", [id]),
    pool.query<Reward>("select * from rewards where member_id = $1 order by cycle desc, tier", [id]),
  ]);
  const current = rewards.rows.filter((r) => r.cycle === m.cycle);
  const history = rewards.rows.filter((r) => r.redeemed_at);
  const wallet = saveToWalletUrl(m);
  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/" className="muted" style={{ textDecoration: "none" }}>← Socios</Link>
          <h1>{m.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{m.email}{m.phone && ` · ${m.phone}`} · Alta {m.created_at.toLocaleDateString("es-ES")} · Ciclo {m.cycle}</p>
        </div>
        {wallet
          ? <a href={wallet} className="wallet-btn" target="_blank" rel="noopener"><Icon name="wallet" />Añadir a Google Wallet</a>
          : <span className="muted">Google Wallet no configurado</span>}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="grid two-col">
        <div className="stack">
          <LoyaltyCard name={m.name} card={m.card_number} points={m.points} valueCents={m.value_cents} />
          <div className="card stack">
            <h2>Recompensas</h2>
            {current.length === 0 && <p className="muted" style={{ margin: 0 }}>Aún no hay recompensas en este ciclo.</p>}
            {current.map((r) => (
              <div key={r.id} className={`reward${r.redeemed_at ? " used" : ""}`}>
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <Icon name={r.redeemed_at ? "check_circle" : "redeem"} />
                  <span><b>{tierLabel(r.tier)}</b><div className="muted" style={{ fontSize: 11 }}>
                    {r.redeemed_at ? `Canjeada ${r.redeemed_at.toLocaleDateString("es-ES")}` : `Desbloqueada ${r.unlocked_at.toLocaleDateString("es-ES")}`}
                  </div></span>
                </span>
                {!r.redeemed_at && (
                  <form action={redeem}>
                    <input type="hidden" name="member_id" value={m.id} />
                    <input type="hidden" name="reward_id" value={r.id} />
                    <button className="btn gold">Canjear</button>
                  </form>
                )}
              </div>
            ))}
            {history.some((r) => r.cycle !== m.cycle) && (
              <p className="muted" style={{ margin: 0, fontSize: 11 }}>
                Ciclos anteriores: {history.filter((r) => r.cycle !== m.cycle).length} recompensas canjeadas.
              </p>
            )}
          </div>
        </div>
        <div className="stack">
          <div className="card"><h2>Escalera de recompensas</h2><Ladder points={m.points} /></div>
          <form action={adjust} className="card row">
            <input type="hidden" name="member_id" value={m.id} />
            <label style={{ width: 130 }}>Puntos (+/−)<input name="points" type="number" step="1" min="-100" max="100" required /></label>
            <label style={{ flex: 1, minWidth: 180 }}>Motivo<input name="reason" placeholder="Regalo, corrección…" /></label>
            <button className="btn ghost"><Icon name="tune" />Ajustar</button>
          </form>
          <div className="card table-card">
            <div className="head"><h2>Movimientos</h2></div>
            <table>
              <thead><tr><th>Fecha</th><th>Concepto</th><th className="num">Puntos</th></tr></thead>
              <tbody>
                {moves.rows.map((mv) => (
                  <tr key={mv.id}>
                    <td>{mv.created_at.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{mv.reason}</td>
                    <td className={`num ${mv.value_cents < 0 ? "neg" : "pos"}`}>{mv.value_cents > 0 ? "+" : ""}{formatPoints(mv.value_cents)}</td>
                  </tr>
                ))}
                {!moves.rows.length && <tr><td colSpan={3} className="muted">Sin movimientos.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
