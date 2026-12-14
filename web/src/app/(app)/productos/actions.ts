"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { removeProductImage, saveProductImage } from "@/server/product-images";
import { productImageUrl } from "@/lib/images";
import { createProduct, saveCategory, updateProduct, type CategoryPayload, type ProductPayload } from "@/server/products";

export async function createProductAction(input: ProductPayload) {
  return run(async () => {
    const u = await requireAction("product.manage");
    const r = await createProduct(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function updateProductAction(id: number, input: ProductPayload) {
  return run(async () => {
    const u = await requireAction("product.manage");
    const r = await updateProduct(u, id, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function saveCategoryAction(id: number | null, input: CategoryPayload) {
  return run(async () => {
    const u = await requireAction("product.manage");
    const r = await saveCategory(u, id, input);
    revalidatePath("/", "layout");
    return r;
  });
}

/** Sube o reemplaza la foto (FormData "photo"). El navegador ya la reduce antes de enviarla. */
export async function uploadProductImageAction(id: number, form: FormData) {
  return run(async () => {
    const u = await requireAction("product.manage");
    const file = form.get("photo");
    if (!(file instanceof File)) throw new BizError("imagen_vacia", "No llegó ninguna foto.");
    const r = await saveProductImage(u, id, Buffer.from(await file.arrayBuffer()));
    revalidatePath("/", "layout");
    return { imageUrl: productImageUrl(id, r.imageAt) };
  });
}

export async function removeProductImageAction(id: number) {
  return run(async () => {
    const u = await requireAction("product.manage");
    await removeProductImage(u, id);
    revalidatePath("/", "layout");
    return { imageUrl: null };
  });
}

/** Al escanear o escribir un código en el formulario: ¿ya existe? (para avisar antes de guardar) */
export async function lookupCodeAction(code: string) {
  return run(async () => {
    await requireAction("product.manage");
    const c = code.trim().toUpperCase();
    if (!c || c.length > 40) return null;
    const [p] = await db.select({ id: schema.products.id, name: schema.products.name }).from(schema.products).where(eq(schema.products.code, c));
    return p ?? null;
  });
}
