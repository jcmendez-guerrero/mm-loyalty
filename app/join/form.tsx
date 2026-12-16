"use client";
import Script from "next/script";
import { useActionState } from "react";
import { enrol } from "@/app/actions";

declare const grecaptcha: { ready(cb: () => void): void; execute(key: string, o: { action: string }): Promise<string> };
const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

const token = () =>
  SITE_KEY && typeof grecaptcha !== "undefined"
    ? new Promise<string>((ok) => grecaptcha.ready(() => grecaptcha.execute(SITE_KEY, { action: "join" }).then(ok)))
    : Promise.resolve("");

export function JoinForm() {
  const [state, action, pending] = useActionState(async (prev: { error?: string }, f: FormData) => {
    f.set("recaptcha", await token());
    return enrol(prev, f);
  }, {});
  return (
    <form action={action} className="card stack" style={{ padding: 24 }}>
      {SITE_KEY && <Script src={`https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`} />}
      <h2 style={{ fontSize: 20 }}>Consigue tu tarjeta</h2>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      <label>Nombre<input name="name" required autoComplete="name" maxLength={200} /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} /></label>
      <label>Teléfono (opcional)<input name="phone" type="tel" autoComplete="tel" maxLength={30} /></label>
      <label style={{ display: "flex", gap: 10, alignItems: "start", fontWeight: 400 }}>
        <input name="terms" type="checkbox" required style={{ marginTop: 2 }} />
        <span>Acepto las condiciones del programa y la política de privacidad.</span>
      </label>
      <button className="btn" disabled={pending} style={{ width: "100%", justifyContent: "center", padding: 12 }}>
        {pending ? "Enviando…" : "Unirme al club"}
      </button>
      {SITE_KEY && (
        <p className="muted" style={{ fontSize: 11, margin: 0 }}>
          Protegido por reCAPTCHA. Se aplican la <a href="https://policies.google.com/privacy">Política de privacidad</a> y
          los <a href="https://policies.google.com/terms">Términos</a> de Google.
        </p>
      )}
    </form>
  );
}
