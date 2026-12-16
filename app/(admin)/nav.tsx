"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", icon: "loyalty", label: "Socios y puntos", match: (p: string) => p === "/" || p.startsWith("/members") },
  { href: "/join", icon: "person_add", label: "Inscripción pública", match: () => false, external: true },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Principal">
      <div className="label">Club de fidelización</div>
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="nav-item" aria-current={i.match(path) ? "page" : undefined}
          {...(i.external ? { target: "_blank" } : {})}>
          <span className="icon" aria-hidden="true">{i.icon}</span>{i.label}
          {i.external && <span className="icon" aria-hidden="true" style={{ fontSize: 16, marginLeft: "auto" }}>open_in_new</span>}
        </Link>
      ))}
    </nav>
  );
}
