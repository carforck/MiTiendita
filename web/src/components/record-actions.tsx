"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { removeRecordAction, setActiveAction } from "@/app/(app)/record-actions";
import type { Entity, UseCount } from "@/server/records";
import { Button } from "./ui";
import { Sheet } from "./sheet";

/**
 * Botones Eliminar / Desactivar / Reactivar de un registro maestro.
 * Eliminar borra solo si nunca se usó; si tiene historial, explica por qué y ofrece desactivar.
 */
export function RecordActions({ entity, id, name, active, after, compact, onDone }: {
  entity: Entity; id: number; name: string; active: boolean;
  after?: string; // a dónde ir tras eliminar (en páginas de detalle)
  compact?: boolean; // solo íconos (en filas de tablas)
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState<null | "delete" | "deactivate">(null);
  const [uses, setUses] = useState<UseCount[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const close = () => { setAsk(null); setUses(null); setErr(null); };
  const finish = (deleted: boolean) => {
    close(); onDone?.();
    if (deleted && after) router.push(after); else router.refresh();
  };
  const doDelete = () => start(async () => {
    setErr(null);
    const r = await removeRecordAction(entity, id);
    if (!r.ok) return setErr(r.message);
    if (r.data.deleted) return finish(true);
    setUses(r.data.uses);
  });
  const doActive = (on: boolean) => start(async () => {
    setErr(null);
    const r = await setActiveAction(entity, id, on);
    if (!r.ok) { setAsk(ask ?? "deactivate"); return setErr(r.message); }
    finish(false);
  });

  const size = compact ? "sm" : "md";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Button type="button" variant="secondary" size={size} disabled={pending} onClick={() => setAsk("deactivate")} title="Desactivar" aria-label={`Desactivar ${name}`}>
            <Archive className="size-4" />{!compact && "Desactivar"}
          </Button>
        ) : (
          <Button type="button" variant="secondary" size={size} disabled={pending} onClick={() => doActive(true)} title="Reactivar" aria-label={`Reactivar ${name}`}>
            <ArchiveRestore className="size-4" />{!compact && "Reactivar"}
          </Button>
        )}
        <Button type="button" variant="danger" size={size} disabled={pending} onClick={() => setAsk("delete")} title="Eliminar" aria-label={`Eliminar ${name}`}>
          <Trash2 className="size-4" />{!compact && "Eliminar"}
        </Button>
      </div>

      {ask && (
        <Sheet title={uses ? "No se puede eliminar" : ask === "delete" ? `¿Eliminar ${name}?` : `¿Desactivar ${name}?`} onClose={close}>
          {uses ? (
            <div className="space-y-3 text-sm">
              <p>
                <b>{name}</b> ya tiene historial: {uses.map((u) => `${u.count} ${u.label}`).join(", ")}. Borrarlo dañaría esos registros.
              </p>
              <p className="text-ink-2">
                {active ? "Puedes desactivarlo: deja de aparecer para vender, comprar y en los selectores, y lo puedes reactivar cuando quieras." : "Ya está desactivado. Su historial se conserva."}
              </p>
            </div>
          ) : ask === "delete" ? (
            <p className="text-sm">Se borrará para siempre. Solo es posible si nunca se ha usado; si tiene historial te ofreceré desactivarlo.</p>
          ) : (
            <p className="text-sm">Deja de aparecer para vender, comprar y en los selectores. Su historial se conserva y lo puedes reactivar cuando quieras.</p>
          )}
          {err && <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>Cancelar</Button>
            {uses ? (
              active && <Button type="button" disabled={pending} onClick={() => doActive(false)}><Archive className="size-4" />Desactivar</Button>
            ) : ask === "delete" ? (
              <Button type="button" variant="danger" disabled={pending} onClick={doDelete}><Trash2 className="size-4" />Eliminar</Button>
            ) : (
              <Button type="button" disabled={pending} onClick={() => doActive(false)}><Archive className="size-4" />Desactivar</Button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
