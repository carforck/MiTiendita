import { currentUser } from "@/server/auth";
import { can } from "@/domain/permissions";
import { readExpenseImage } from "@/server/expenses";

/** Sirve el soporte de un gasto. El cajero solo ve los suyos (también por URL directa); el admin, todos. */
export async function GET(_req: Request, ctx: RouteContext<"/img/gasto/[id]">) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("No encontrado", { status: 404 });
  const user = await currentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!can(user.role, "expense.create")) return new Response("Prohibido", { status: 403 });
  const img = await readExpenseImage(user, id);
  if (!img) return new Response("Sin soporte", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // La URL lleva ?v=<fecha>; privada porque depende del usuario
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
