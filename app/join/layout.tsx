import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public">
      <header><img src="/logo.jpg" alt="Mundo Mascotix" /></header>
      {children}
    </div>
  );
}
