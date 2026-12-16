import type { ReactNode } from "react";
import { Nav } from "./nav";
import { Icon } from "../components";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <aside className="sidebar">
        <div className="brand"><img src="/logo.jpg" alt="Mundo Mascotix" /></div>
        <Nav />
        <div className="foot">
          <div><Icon name="point_of_sale" /><span><b style={{ display: "block", fontSize: 11 }}>TPV SIWEB360</b><span className="muted" style={{ fontSize: 11 }}>Tarjeta en «Observaciones»</span></span></div>
        </div>
      </aside>
      <header className="topbar">
        <span className="display" style={{ fontSize: 16, fontWeight: 600 }}>Club Mundo Mascotix</span>
        <span className="status-pill">Admin</span>
      </header>
      <div className="content">{children}</div>
    </>
  );
}
