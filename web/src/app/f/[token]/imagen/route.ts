import { readInvoiceShare } from "@/server/invoice-shares";

/** Imagen de una factura compartida. Pública: el token aleatorio es la llave (la usa la vista previa de WhatsApp). */
export async function GET(_req: Request, ctx: RouteContext<"/f/[token]/imagen">) {
  const share = await readInvoiceShare((await ctx.params).token);
  if (!share) return new Response("Factura no encontrada", { status: 404 });
  return new Response(new Uint8Array(share.data), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="factura-${share.saleId}.png"`,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
