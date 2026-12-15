"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { ArrowLeftRight, Camera, Factory, ImagePlus, Info, Landmark, PiggyBank, Plus, ReceiptText, Trash2, Wallet } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { shrink } from "../productos/photo-field";
import { createExpenseAction } from "./actions";
import { MoneyInput } from "@/components/money-input";
import { Button, Input, Label } from "@/components/ui";
import { toast } from "@/components/toast";
import { DynIcon, tint } from "@/components/icons";
import { EXPENSE_CATEGORIES, type ExpenseKind, type PaidFrom } from "@/domain/expenses";
import { formatMoney, toCents } from "@/domain/money";

export interface CashContext {
  /** Turno abierto del usuario (null si no tiene). */
  sessionId: number | null;
  hasFund: boolean;
  drawer: number; // esperado en el cajón ahora
  fund: number; // esperado en el fondo aparte ahora
}
export type SupplierOption = { id: number; name: string; company: string | null };

/** Botón grande (tarjeta) o normal que abre la hoja para registrar un gasto o un pago a proveedor. */
export function ExpenseButton({ cash, suppliers, tile }: { cash: CashContext; suppliers: SupplierOption[]; tile?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {tile ? (
        <button type="button" onClick={() => setOpen(true)}
          className="flex w-full items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-left shadow-card transition hover:bg-surface-2 active:scale-[0.99]">
          <span className={clsx("grid size-11 shrink-0 place-items-center rounded-[12px] text-white shadow-sm", tint("purple").solid)}><ReceiptText className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Registrar gasto o pago a proveedor</span>
            <span className="block text-sm text-ink-2">Servicios, bolsas, domicilios… o el señor del pan. Queda pendiente de aprobación.</span>
          </span>
          <Plus className="size-5 shrink-0 text-accent" />
        </button>
      ) : (
        <Button onClick={() => setOpen(true)}><Plus className="size-4" /> Registrar gasto o pago</Button>
      )}
      {open && <ExpenseSheet cash={cash} suppliers={suppliers} onClose={() => setOpen(false)} onDone={() => setOpen(false)} />}
    </>
  );
}

const OTHER_SUPPLIER = "otro";

function ExpenseSheet({ cash, suppliers, onClose, onDone }: { cash: CashContext; suppliers: SupplierOption[]; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<ExpenseKind>("expense");
  const [category, setCategory] = useState<string>("");
  const [supplier, setSupplier] = useState<string>("");
  const [amount, setAmount] = useState("");
  const [paidFrom, setPaidFrom] = useState<PaidFrom>(cash.sessionId ? "drawer" : "other");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const available = paidFrom === "drawer" ? cash.drawer : paidFrom === "fund" ? cash.fund : undefined;
  const cents = amount ? toCents(amount) : null;
  const over = available !== undefined && cents !== null && cents > available;

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusyPhoto(true);
    setPhoto(await shrink(f, 1600));
    setBusyPhoto(false);
  };

  const submit = (fd: FormData) => {
    setError(null);
    fd.set("kind", kind);
    fd.set("paidFrom", paidFrom);
    if (kind === "expense") {
      if (!category) return setError("Elige la categoría del gasto.");
      fd.set("category", category);
    } else {
      if (!supplier) return setError("Elige el proveedor (o «Otro» para escribir el nombre).");
      if (supplier !== OTHER_SUPPLIER) fd.set("supplierId", supplier);
    }
    if (photo) fd.set("photo", photo, "soporte.jpg");
    start(async () => {
      const what = kind === "expense" ? "Gasto" : "Pago a proveedor";
      const from = paidFrom === "drawer" ? "de la caja" : paidFrom === "fund" ? "del fondo aparte" : "por transferencia u otro";
      // El error se queda en el formulario (con lo digitado); el aviso cuenta el avance y el resultado
      const r = await toast.promise(createExpenseAction(fd), {
        loading: `Registrando ${what.toLowerCase()}…`, loadingDetail: photo ? "Subiendo la foto del soporte" : undefined,
        success: (d) => ({ message: `${what} #${d.id} registrado`, detail: `${formatMoney(toCents(amount) ?? 0)} ${from} · pendiente de aprobación`, duration: 6000 }),
        error: () => null,
      });
      if (!r.ok) return setError(r.message);
      onDone();
    });
  };

  const pockets: { id: PaidFrom; label: string; hint: string; icon: typeof Wallet; disabled?: boolean }[] = [
    { id: "drawer", label: "Caja", hint: cash.sessionId ? `Hay ${formatMoney(cash.drawer)}` : "Abre tu turno", icon: Wallet, disabled: !cash.sessionId },
    ...(cash.hasFund ? [{ id: "fund" as const, label: "Fondo aparte", hint: `Quedan ${formatMoney(cash.fund)}`, icon: PiggyBank, disabled: !cash.sessionId }] : []),
    { id: "other", label: "Transferencia u otro", hint: "No toca el efectivo", icon: Landmark },
  ];

  return (
    <Sheet title="Registrar gasto o pago" subtitle="Queda pendiente hasta que el administrador lo apruebe." onClose={onClose} wide>
      {/* onSubmit (no action): si el servidor rechaza, lo digitado no se borra */}
      <form onSubmit={(ev) => { ev.preventDefault(); submit(new FormData(ev.currentTarget)); }} className="space-y-4">
        {/* Tipo */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.05] p-1 text-sm" role="radiogroup" aria-label="Tipo">
          {([["expense", "Gasto", ReceiptText], ["supplier_payment", "Pago a proveedor", Factory]] as const).map(([k, label, I]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={clsx("flex items-center justify-center gap-1.5 rounded-[9px] py-1.5 font-medium transition", kind === k ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>
              <I className="size-4" /> {label}
            </button>
          ))}
        </div>

        {kind === "expense" ? (
          <fieldset>
            <legend className="mb-1.5 block text-[13px] font-medium text-ink-2">Categoría</legend>
            <div className="grid grid-cols-2 gap-2">
              {EXPENSE_CATEGORIES.map((c) => (
                <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
                  className={clsx("flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[13px] transition",
                    category === c.id ? "border-accent bg-accent-soft font-medium text-ink" : "border-line hover:bg-surface-2")}>
                  <span className={clsx("grid size-7 shrink-0 place-items-center rounded-[8px]", tint(c.color).tile)}><DynIcon name={c.icon} className="size-4" /></span>
                  <span className="min-w-0 leading-tight">{c.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <>
            <div>
              <Label htmlFor="exp-supplier">Proveedor</Label>
              <select id="exp-supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)}
                className="h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent focus:bg-surface focus:ring-4 focus:ring-accent-soft">
                <option value="">Elige…</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.company ? ` · ${s.company}` : ""}</option>)}
                <option value={OTHER_SUPPLIER}>Otro (escribir el nombre)</option>
              </select>
            </div>
            {supplier === OTHER_SUPPLIER && (
              <div><Label htmlFor="exp-sname">Nombre del proveedor</Label><Input id="exp-sname" name="supplierName" required minLength={2} maxLength={80} placeholder="Ej. Panadería El Trigal" /></div>
            )}
            <div><Label htmlFor="exp-ref">Factura o remisión (opcional)</Label><Input id="exp-ref" name="invoiceRef" maxLength={40} placeholder="Ej. R-1234" /></div>
            <p className="flex gap-2 rounded-xl bg-accent-soft/60 px-3 py-2 text-xs text-ink-2">
              <Info className="mt-0.5 size-3.5 shrink-0 text-accent" />
              Esto registra solo el pago. Para que la mercancía entre al inventario, regístrala en Compras.
            </p>
          </>
        )}

        <div>
          <Label htmlFor="exp-amount">Monto</Label>
          <MoneyInput id="exp-amount" name="amount" value={amount} onValue={setAmount} required placeholder="0" className="text-lg" maxCents={available} />
        </div>
        <div>
          <Label htmlFor="exp-desc">Descripción{kind === "supplier_payment" ? " (opcional)" : ""}</Label>
          <Input id="exp-desc" name="description" maxLength={200} required={kind === "expense"} minLength={kind === "expense" ? 3 : undefined}
            placeholder={kind === "expense" ? "Ej. Paquete de bolsas, recibo de la luz…" : "Ej. Pan del día"} />
        </div>

        <fieldset>
          <legend className="mb-1.5 block text-[13px] font-medium text-ink-2">¿De dónde sale el dinero?</legend>
          <div className={clsx("grid gap-2", pockets.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {pockets.map((p) => (
              <button key={p.id} type="button" aria-pressed={paidFrom === p.id} disabled={p.disabled} onClick={() => setPaidFrom(p.id)}
                className={clsx("flex min-w-0 flex-col items-center gap-0.5 rounded-xl border px-1.5 py-2 text-center transition disabled:opacity-40",
                  paidFrom === p.id ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}>
                <p.icon className={clsx("size-4", paidFrom === p.id ? "text-accent" : "text-ink-2")} />
                <span className="text-[13px] font-medium leading-tight">{p.label}</span>
                <span className="tabular text-[11px] leading-tight text-ink-2">{p.hint}</span>
              </button>
            ))}
          </div>
          {paidFrom === "other" && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-2"><ArrowLeftRight className="size-3.5" /> No afecta el efectivo del arqueo.</p>}
          {over && <p className="mt-1.5 text-xs text-danger">Ese monto es mayor que lo disponible en {paidFrom === "drawer" ? "el cajón" : "el fondo aparte"}.</p>}
        </fieldset>

        <div>
          <div className="mb-1.5 text-[13px] font-medium text-ink-2">Soporte (opcional)</div>
          <div className="flex items-center gap-3">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob)
              <img src={preview} alt="Soporte del gasto" className="size-16 rounded-xl border border-line bg-white object-cover" />
            ) : (
              <span className="grid size-16 place-items-center rounded-xl border border-dashed border-line text-ink-3"><ReceiptText className="size-6" /></span>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={busyPhoto} onClick={() => camRef.current?.click()}><Camera className="size-4" /> Tomar foto</Button>
              <Button type="button" variant="secondary" size="sm" disabled={busyPhoto} onClick={() => fileRef.current?.click()}><ImagePlus className="size-4" /> Subir</Button>
              {photo && <Button type="button" variant="ghost" size="sm" onClick={() => setPhoto(null)} aria-label="Quitar soporte"><Trash2 className="size-4" /> Quitar</Button>}
            </div>
          </div>
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Archivo del soporte" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>

        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" disabled={busyPhoto} pending={pending} pendingText="Registrando…">{busyPhoto ? "Preparando foto…" : kind === "expense" ? "Registrar gasto" : "Registrar pago"}</Button>
      </form>
    </Sheet>
  );
}
