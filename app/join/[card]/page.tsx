import { notFound } from "next/navigation";
import { pool, type Member } from "@/lib/db";
import { saveToWalletUrl } from "@/lib/wallet";
import { validCardKey } from "@/lib/card";
import { Icon, Ladder, LoyaltyCard } from "@/app/components";

export const dynamic = "force-dynamic";

export default async function Welcome({ params, searchParams }: {
  params: Promise<{ card: string }>; searchParams: Promise<{ k?: string }>;
}) {
  const { card } = await params;
  if (!validCardKey(card, (await searchParams).k)) notFound();
  const m = (await pool.query<Member>("select * from members where card_number = $1", [card])).rows[0];
  if (!m) notFound();
  const wallet = saveToWalletUrl(m);
  return (
    <main>
      <section className="hero stack">
        <div className="label">Bienvenida al club</div>
        <h1>¡Hola, {m.name}!</h1>
        <p className="lead">Ya eres socio. Guarda tu tarjeta en el móvil y enséñala en caja en cada compra.</p>
        {wallet && <a href={wallet} className="wallet-btn"><Icon name="wallet" />Añadir a Google Wallet</a>}
        <p className="muted">Tu número de socio: <b className="mono">{m.card_number}</b></p>
      </section>
      <div className="stack">
        <LoyaltyCard name={m.name} card={m.card_number} points={m.points} valueCents={m.value_cents} />
        <div className="card"><Ladder points={m.points} /></div>
      </div>
    </main>
  );
}
