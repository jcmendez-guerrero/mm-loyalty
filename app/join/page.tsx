import { JoinForm } from "./form";
import { Icon, Ladder } from "@/app/components";

export const metadata = { title: "Únete al Club Mundo Mascotix" };

export default function Join() {
  return (
    <main>
      <section className="hero stack">
        <div className="label">Club Mundo Mascotix</div>
        <h1>Cada visita cuenta para tu mascota</h1>
        <p className="lead">Suma 1 punto por cada 20 € de compra o por cada servicio de peluquería, y desbloquea descuentos y una peluquería gratis.</p>
        <div className="card"><Ladder points={0} /></div>
        <div className="how">
          <div className="card"><Icon name="wallet" /><span><b>En tu móvil</b><br />Tu tarjeta en Google Wallet, siempre a mano.</span></div>
          <div className="card"><Icon name="qr_code_scanner" /><span><b>Enséñala en caja</b><br />Escaneamos tu código y sumas al instante.</span></div>
          <div className="card"><Icon name="savings" /><span><b>Los céntimos cuentan</b><br />Lo que sobra de 20 € se guarda para la próxima.</span></div>
          <div className="card"><Icon name="content_cut" /><span><b>Peluquería gratis</b><br />Al llegar a 10 puntos, y vuelta a empezar.</span></div>
        </div>
      </section>
      <JoinForm />
    </main>
  );
}
