"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { pool, addMovement, redeemReward } from "@/lib/db";
import { syncTickets } from "@/lib/siweb";
import { cardKey } from "@/lib/card";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { POINT_CENTS } from "@/lib/points";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function enrol(_: unknown, f: FormData): Promise<{ error?: string }> {
  if (!(await verifyRecaptcha(str(f, "recaptcha"), "join"))) {
    return { error: "No hemos podido verificar que no eres un robot. Inténtalo de nuevo." };
  }
  const name = str(f, "name"), email = str(f, "email").toLowerCase(), phone = str(f, "phone") || null;
  if (!name || name.length > 200) return { error: "Indica tu nombre." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { error: "Email no válido." };
  if (phone && phone.length > 30) return { error: "Teléfono no válido." };
  if (f.get("terms") !== "on") return { error: "Debes aceptar las condiciones del programa." };
  const r = await pool.query<{ card_number: string }>(
    `insert into members (name, email, phone, terms_accepted_at) values ($1,$2,$3,now())
     on conflict (email) do nothing returning card_number`,
    [name, email, phone],
  );
  // Don't reveal an existing member's card to whoever types their email.
  if (!r.rows[0]) return { error: "Este email ya está inscrito. Pide tu tarjeta en tienda." };
  redirect(`/join/${r.rows[0].card_number}?k=${cardKey(r.rows[0].card_number)}`);
}

export async function adjust(f: FormData) {
  const id = Number(f.get("member_id"));
  const points = Number(f.get("points"));
  const reason = str(f, "reason") || "Ajuste manual";
  if (!Number.isInteger(id) || !Number.isInteger(points) || points === 0 || Math.abs(points) > 100) {
    throw new Error("Puntos no válidos");
  }
  const m = await pool.query<{ points: number }>("select points from members where id = $1", [id]);
  if (!m.rows[0]) throw new Error("Socio no encontrado");
  if (m.rows[0].points + points < 0) throw new Error("Saldo insuficiente");
  await addMovement(id, points * POINT_CENTS, reason);
  revalidatePath(`/members/${id}`);
}

export async function redeem(f: FormData) {
  const id = Number(f.get("member_id"));
  await redeemReward(id, Number(f.get("reward_id")));
  revalidatePath(`/members/${id}`);
}

export async function runSync() {
  const r = await syncTickets();
  revalidatePath("/");
  redirect(`/?synced=${r.awarded}&unmatched=${r.unmatched.length}`);
}
