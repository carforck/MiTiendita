"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { BizError } from "@/server/errors";
import { isEntity, permissionFor, removeRecord, setRecordActive } from "@/server/records";

const PATHS = ["/productos", "/productos/categorias", "/compras/proveedores", "/clientes", "/usuarios", "/metodos-pago", "/pos", "/compras/nueva", "/gastos"];
const refresh = () => PATHS.forEach((p) => revalidatePath(p));

export async function removeRecordAction(entity: unknown, id: number) {
  return run(async () => {
    if (!isEntity(entity)) throw new BizError("invalid", "Registro no válido.");
    const u = await requireAction(permissionFor(entity));
    const r = await removeRecord(u, entity, Number(id));
    if (r.deleted) refresh();
    return r;
  });
}

export async function setActiveAction(entity: unknown, id: number, active: boolean) {
  return run(async () => {
    if (!isEntity(entity) || typeof active !== "boolean") throw new BizError("invalid", "Registro no válido.");
    const u = await requireAction(permissionFor(entity));
    const r = await setRecordActive(u, entity, Number(id), active);
    refresh();
    return r;
  });
}
