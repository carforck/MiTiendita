import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "./audit";
import { toWebp } from "./image-processing";
import { BizError } from "./errors";
import type { SessionUser } from "./auth";

export const IMAGE_SIZE = 480;

/** Reduce y normaliza cualquier foto a WebP cuadrada sobre fondo blanco (como un catálogo). */
export async function toProductWebp(input: Buffer): Promise<Buffer> {
  return toWebp(input, { size: IMAGE_SIZE, square: true });
}

/** Guarda (o reemplaza) la foto de un producto. */
export async function saveProductImage(user: SessionUser | null, productId: number, input: Buffer, source = "upload") {
  const data = await toProductWebp(input);
  return db.transaction(async (tx) => {
    const [p] = await tx.select({ id: schema.products.id, name: schema.products.name, imageAt: schema.products.imageAt })
      .from(schema.products).where(eq(schema.products.id, productId)).for("update");
    if (!p) throw new BizError("no_existe", "El producto no existe.");
    await tx.insert(schema.productImages).values({ productId, mime: "image/webp", data, source })
      .onConflictDoUpdate({ target: schema.productImages.productId, set: { mime: "image/webp", data, source, updatedAt: sql`now()` } });
    const [r] = await tx.update(schema.products).set({ imageAt: sql`now()` }).where(eq(schema.products.id, productId)).returning({ imageAt: schema.products.imageAt });
    if (user) await audit(tx, user, "update", "product", productId, `${p.imageAt ? "Cambió" : "Agregó"} la foto de ${p.name}`, { image: true, bytes: data.length });
    return { imageAt: r.imageAt };
  });
}

export async function removeProductImage(user: SessionUser, productId: number) {
  return db.transaction(async (tx) => {
    const [p] = await tx.select({ name: schema.products.name }).from(schema.products).where(eq(schema.products.id, productId)).for("update");
    if (!p) throw new BizError("no_existe", "El producto no existe.");
    await tx.delete(schema.productImages).where(eq(schema.productImages.productId, productId));
    await tx.update(schema.products).set({ imageAt: null }).where(eq(schema.products.id, productId));
    await audit(tx, user, "update", "product", productId, `Quitó la foto de ${p.name}`, { image: false });
    return { imageAt: null };
  });
}

export async function readProductImage(productId: number) {
  const [img] = await db.select({ mime: schema.productImages.mime, data: schema.productImages.data })
    .from(schema.productImages).where(eq(schema.productImages.productId, productId));
  return img ?? null;
}
