import { currentUser } from "@/server/auth";
import { readProductImage } from "@/server/product-images";

/** Sirve la foto de un producto. Solo para usuarios con sesión (o en modo prueba). */
export async function GET(_req: Request, ctx: RouteContext<"/img/producto/[id]">) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("No encontrado", { status: 404 });
  if (!(await currentUser())) return new Response("No autorizado", { status: 401 });
  const img = await readProductImage(id);
  if (!img) return new Response("Sin foto", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // La URL lleva ?v=<fecha>: al cambiar la foto cambia la URL
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
