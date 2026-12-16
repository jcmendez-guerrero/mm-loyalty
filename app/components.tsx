import { TIERS, CYCLE_POINTS, nextTier, POINT_CENTS } from "@/lib/points";

export const Icon = ({ name, label }: { name: string; label?: string }) =>
  label ? <span className="icon" role="img" aria-label={label}>{name}</span> : <span className="icon" aria-hidden="true">{name}</span>;

const pct = (p: number) => `${Math.min(p, CYCLE_POINTS) / CYCLE_POINTS * 100}%`;

/** 3 → 5% · 5 → 10% · 8 → 15% · 10 → free grooming, with progress. */
export function Ladder({ points }: { points: number }) {
  const next = nextTier(points);
  return (
    <div className="ladder">
      <div className="track" role="img" aria-label={`${points} de ${CYCLE_POINTS} puntos`}>
        <div className="fill" style={{ width: pct(points) }} />
        {TIERS.map((t) => (
          <div key={t.tier} className={`stop${points >= t.tier ? " on" : ""}`} style={{ left: pct(t.tier) }}>
            <div className="dot">{t.tier}</div>
            <span>{t.tier === CYCLE_POINTS ? "Peluquería" : t.label.replace(" de descuento", "")}</span>
          </div>
        ))}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {next ? <>Faltan <b>{next.tier - points}</b> {next.tier - points === 1 ? "punto" : "puntos"} para <b>{next.label.toLowerCase()}</b>.</> : <b>¡Peluquería gratis desbloqueada!</b>}
      </p>
    </div>
  );
}

export function LoyaltyCard({ name, card, points, valueCents }: { name: string; card: string; points: number; valueCents: number }) {
  const towardNext = (valueCents % POINT_CENTS) / 100;
  return (
    <div className="loyalty-card">
      <div className="row" style={{ alignItems: "start" }}>
        <span className="logo"><img src="/logo.jpg" alt="Mundo Mascotix" /></span>
        <span className="chip-gold">Club</span>
      </div>
      <div>
        <div className="pts">{points}<small>puntos</small></div>
        {towardNext > 0 && <div style={{ fontSize: 12, opacity: .85 }}>+{towardNext.toLocaleString("es-ES", { style: "currency", currency: "EUR" })} hacia el siguiente punto</div>}
      </div>
      <div className="row">
        <span className="who">{name}</span>
        <span className="num">{card}</span>
      </div>
    </div>
  );
}
