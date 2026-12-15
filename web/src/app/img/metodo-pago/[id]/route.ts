import { currentUser } from "@/server/auth";
import { readMethodQr } from "@/server/methods";

/** Sirve el QR de cobro de un método de pago. Solo para usuarios con sesión (o en modo prueba). */
export async function GET(_req: Request, ctx: RouteContext<"/img/metodo-pago/[id]">) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("No encontrado", { status: 404 });
  if (!(await currentUser())) return new Response("No autorizado", { status: 401 });
  const img = await readMethodQr(id);
  if (!img) return new Response("Sin QR", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // La URL lleva ?v=<fecha>: al cambiar el QR cambia la URL
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
