"use server";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { removeProductImage, saveProductImage } from "@/server/product-images";
import { productImageUrl } from "@/lib/images";
import { codeMatches, createProduct, saveCategory, saveProductAliases, updateProduct, type CategoryPayload, type ProductPayload } from "@/server/products";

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
    // Compara normalizado: "7702 001-040.107" avisa si ya existe "7702001040107" (ver normalizeCode)
    const c = code.trim();
    if (!c || c.length > 60) return null;
    const [p] = await db.select({ id: schema.products.id, name: schema.products.name }).from(schema.products).where(codeMatches(c)).limit(1);
    return p ?? null;
  });
}

/** Alias para el Ayudante ("pan" → Pan tajado Bimbo). */
export async function saveAliasesAction(id: number, aliases: string[]) {
  return run(async () => {
    const u = await requireAction("product.manage");
    if (!Number.isInteger(id) || id <= 0) throw new BizError("invalid", "Producto no válido.");
    const r = await saveProductAliases(u, id, aliases);
    revalidatePath("/", "layout");
    return r;
  });
}
