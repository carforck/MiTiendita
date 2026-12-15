"use client";
import { useEffect, useState, useTransition } from "react";
import { Check, Image as ImageIcon, X } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { reviewExpenseAction } from "./actions";
import { toast } from "@/components/toast";
import { Badge, Button, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { categoryLook, PAID_FROM_LABEL, REVIEW_NOTE_MAX, REVIEW_NOTE_MIN, STATUS_LABEL, type ExpenseKind, type ExpenseStatus, type PaidFrom } from "@/domain/expenses";
import { formatMoney } from "@/domain/money";
import { formatDateTime } from "@/lib/format";

export interface ExpenseItem {
  id: number; kind: ExpenseKind; category: string; description: string; amount: number; paidFrom: PaidFrom;
  sessionId: number | null; supplierName: string | null; invoiceRef: string | null; status: ExpenseStatus;
  userName: string; reviewerName: string | null; reviewNote: string | null; reviewedAt: string | null; createdAt: string; imageUrl: string | null;
}

const STATUS_TONE: Record<ExpenseStatus, "warn" | "ok" | "danger"> = { pending: "warn", approved: "ok", rejected: "danger" };
const POCKET_TONE: Record<PaidFrom, "neutral" | "accent"> = { drawer: "neutral", fund: "accent", other: "neutral" };

export function ExpenseList({ items, canReview, showUser = true }: { items: ExpenseItem[]; canReview?: boolean; showUser?: boolean }) {
  const [zoom, setZoom] = useState<ExpenseItem | null>(null);
  const [rejecting, setRejecting] = useState<ExpenseItem | null>(null);
  const [approving, setApproving] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const approve = (x: ExpenseItem) => start(async () => {
    setApproving(x.id);
    await toast.promise(reviewExpenseAction(x.id, "approve", ""), {
      loading: `Aprobando #${x.id}…`,
      success: { message: `${x.kind === "supplier_payment" ? "Pago" : "Gasto"} #${x.id} aprobado`, detail: `${formatMoney(x.amount)} · registró ${x.userName}` },
    });
    setApproving(null);
  });

  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((x) => {
          const look = categoryLook(x.kind, x.category);
          return (
            <li key={x.id} className="flex gap-3 px-4 py-3 sm:px-5">
              <IconTile name={look.icon} color={look.color} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{x.kind === "supplier_payment" ? x.supplierName : look.label}</div>
                    <div className="break-words text-sm text-ink-2">{x.description}{x.invoiceRef ? ` · Fact. ${x.invoiceRef}` : ""}</div>
                  </div>
                  <div className="tabular shrink-0 text-right text-sm font-semibold">{formatMoney(x.amount)}</div>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                  <Badge tone={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge>
                  <Badge tone={POCKET_TONE[x.paidFrom]}>{x.kind === "supplier_payment" ? "Pago a proveedor" : "Gasto"} · {PAID_FROM_LABEL[x.paidFrom]}</Badge>
                  <span>#{x.id}{showUser ? ` · ${x.userName}` : ""} · {formatDateTime(new Date(x.createdAt))}{x.sessionId ? ` · turno #${x.sessionId}` : ""}</span>
                </div>
                {x.status !== "pending" && (x.reviewNote || x.status === "rejected") && (
                  <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-xs ${x.status === "rejected" ? "bg-danger/8 text-danger" : "bg-ok/8 text-ink-2"}`}>
                    {x.status === "rejected" ? `Rechazado por ${x.reviewerName ?? "—"}` : `Aprobado por ${x.reviewerName ?? "—"}`}{x.reviewNote ? `: ${x.reviewNote}` : ""}
                    {x.status === "rejected" && ` · El dinero ya salió; registró ${x.userName}.`}
                  </p>
                )}
                {(x.imageUrl || (canReview && x.status === "pending")) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {x.imageUrl && (
                      <button type="button" onClick={() => setZoom(x)} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-1 pr-2.5 text-xs text-ink-2 hover:text-ink" aria-label={`Ver soporte del #${x.id}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- servido por nuestra ruta, ya reducido */}
                        <img src={x.imageUrl} alt="" loading="lazy" className="size-8 rounded-md bg-white object-cover" />
                        <ImageIcon className="size-3.5" /> Soporte
                      </button>
                    )}
                    {canReview && x.status === "pending" && (
                      <span className="ml-auto flex gap-2">
                        <Button size="sm" variant="secondary" disabled={pending} onClick={() => setRejecting(x)} className="text-danger"><X className="size-4" /> Rechazar</Button>
                        <Button size="sm" disabled={pending} pending={approving === x.id} pendingText="Aprobando…" onClick={() => approve(x)}><Check className="size-4" /> Aprobar</Button>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {zoom?.imageUrl && <Lightbox src={zoom.imageUrl} title={`Soporte #${zoom.id} · ${formatMoney(zoom.amount)}`} onClose={() => setZoom(null)} />}
      {rejecting && <RejectSheet item={rejecting} onClose={() => setRejecting(null)} onDone={() => setRejecting(null)} />}
    </>
  );
}

function Lightbox({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-black/85 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div className="mb-2 flex items-center justify-between text-sm text-white">
        <span>{title}</span>
        <button type="button" onClick={onClose} className="rounded-full bg-white/15 p-1.5" aria-label="Cerrar"><X className="size-4" /></button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- soporte servido por nuestra ruta */}
      <img src={src} alt={title} className="min-h-0 flex-1 rounded-xl object-contain" />
    </div>
  );
}

function RejectSheet({ item, onClose, onDone }: { item: ExpenseItem; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const len = note.trim().length;
  return (
    <Sheet title={`Rechazar #${item.id}`} subtitle={`${formatMoney(item.amount)} · registró ${item.userName}`} onClose={onClose}>
      <form onSubmit={(ev) => {
        ev.preventDefault();
        start(async () => {
          setError(null);
          const r = await toast.promise(reviewExpenseAction(item.id, "reject", note), {
            loading: `Rechazando #${item.id}…`,
            success: { tone: "warn", message: `#${item.id} rechazado`, detail: `Queda a revisar con ${item.userName}` },
            error: () => null,
          });
          if (!r.ok) return setError(r.message);
          onDone();
        });
      }} className="space-y-3">
        <p className="rounded-xl bg-warn/10 px-3 py-2 text-xs text-ink-2">
          {item.paidFrom === "other" ? "Fue pagado por transferencia u otro medio." : "El dinero ya salió de la caja: el movimiento NO se revierte."} El registro queda marcado «Rechazado — a revisar».
        </p>
        <div>
          <Label htmlFor="rej-note">Motivo del rechazo</Label>
          <textarea id="rej-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={REVIEW_NOTE_MAX} required autoFocus
            placeholder="Ej. No corresponde a la tienda; hablar con el cajero"
            className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent focus:bg-surface focus:ring-4 focus:ring-accent-soft" />
          <div className="mt-1 text-right text-xs text-ink-3">{len}/{REVIEW_NOTE_MAX} · mínimo {REVIEW_NOTE_MIN}</div>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button variant="danger" size="lg" className="w-full" disabled={len < REVIEW_NOTE_MIN} pending={pending} pendingText="Rechazando…">Rechazar</Button>
      </form>
    </Sheet>
  );
}
