import Link from "next/link";
import { pool, type Member } from "@/lib/db";
import { CYCLE_POINTS, nextTier } from "@/lib/points";
import { runSync } from "../actions";
import { Icon } from "../components";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ q?: string; synced?: string; unmatched?: string }> }) {
  const { q, synced, unmatched } = await searchParams;
  const [stats, members, sync] = await Promise.all([
    pool.query<{ members: number; outstanding: number; available: number; redeemed30: number }>(`
      select (select count(*)::int from members) members,
             (select coalesce(sum(points),0)::int from members) outstanding,
             (select count(*)::int from rewards r join members m on m.id = r.member_id and m.cycle = r.cycle where r.redeemed_at is null) available,
             (select count(*)::int from rewards where redeemed_at > now() - interval '30 days') redeemed30`),
    pool.query<Member & { last_activity: Date | null; available: number }>(
      `select m.*,
              (select max(created_at) from movements where member_id = m.id) last_activity,
              (select count(*)::int from rewards r where r.member_id = m.id and r.cycle = m.cycle and r.redeemed_at is null) available
       from members m
       where $1::text is null or m.name ilike '%'||$1||'%' or m.email ilike '%'||$1||'%' or m.card_number ilike '%'||$1||'%'
       order by m.points desc, m.value_cents desc limit 200`,
      [q || null],
    ),
    pool.query<{ value: string }>("select value from sync_state where key = 'tickets_from'"),
  ]);
  const s = stats.rows[0];
  return (
    <>
      <div className="page-head">
        <div>
          <div className="label">Club de fidelización</div>
          <h1>Socios y puntos</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>1 punto por cada 20 € o servicio de peluquería · 3 → 5% · 5 → 10% · 8 → 15% · 10 → peluquería gratis</p>
        </div>
        <form action={runSync}>
          <button className="btn"><Icon name="sync" />Sincronizar TPV</button>
          {sync.rows[0] && <div className="muted" style={{ fontSize: 11, marginTop: 4, textAlign: "right" }}>Tickets desde {sync.rows[0].value}</div>}
        </form>
      </div>
      {synced !== undefined && (
        <p className="notice" role="status">Sincronización completada: {synced} tickets con puntos, {unmatched} con tarjeta desconocida.</p>
      )}
      <div className="grid kpis">
        <div className="card kpi"><Icon name="group" /><div><b>{s.members}</b><span className="muted">Socios</span></div></div>
        <div className="card kpi"><Icon name="stars" /><div><b>{s.outstanding}</b><span className="muted">Puntos acumulados</span></div></div>
        <div className="card kpi gold"><Icon name="redeem" /><div><b>{s.available}</b><span className="muted">Recompensas por canjear</span></div></div>
        <div className="card kpi"><Icon name="task_alt" /><div><b>{s.redeemed30}</b><span className="muted">Canjeadas (30 días)</span></div></div>
      </div>
      <div className="card table-card">
        <div className="head">
          <h2>Socios</h2>
          <form role="search" className="search">
            <Icon name="search" />
            <label className="sr-only" htmlFor="q">Buscar socio</label>
            <input id="q" name="q" defaultValue={q} placeholder="Nombre, email o nº de tarjeta" />
          </form>
        </div>
        <table>
          <thead><tr><th>Tarjeta</th><th>Socio</th><th className="num">Puntos</th><th>Progreso</th><th>Recompensas</th><th>Última actividad</th></tr></thead>
          <tbody>
            {members.rows.map((m) => {
              const next = nextTier(m.points);
              return (
                <tr key={m.id}>
                  <td><Link href={`/members/${m.id}`} className="mono">{m.card_number}</Link></td>
                  <td><b>{m.name}</b><div className="muted">{m.email}</div></td>
                  <td className="num"><b>{m.points}</b></td>
                  <td>
                    <div className="progress-mini"><i style={{ width: `${Math.min(m.points, CYCLE_POINTS) * 10}%` }} /></div>
                    <span className="muted" style={{ fontSize: 11 }}>{next ? `${next.label} a ${next.tier}` : "Peluquería gratis"}</span>
                  </td>
                  <td>{m.available > 0 ? <span className="chip-gold">{m.available} disponible{m.available > 1 ? "s" : ""}</span> : <span className="muted">—</span>}</td>
                  <td>{m.last_activity?.toLocaleDateString("es-ES") ?? "—"}</td>
                </tr>
              );
            })}
            {!members.rows.length && <tr><td colSpan={6} className="muted">Sin socios.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
