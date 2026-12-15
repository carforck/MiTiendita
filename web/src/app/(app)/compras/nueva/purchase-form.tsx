"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, ArrowUp, Lock, Minus, PackagePlus, Plus, Search, Trash2, UserPlus } from "lucide-react";
import clsx from "clsx";
import { Badge, Button, Card, Empty, Input, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { INVOICE_MIN_LEN, PURCHASE_MAX_QTY, buildPurchase, normalizeInvoiceRef, validQuantity, validUnitCost } from "@/domain/purchases";
import { codeIncludes } from "@/domain/products";
import { createPurchaseAction } from "../actions";
import { Sheet } from "@/components/sheet";
import { toast } from "@/components/toast";
import { SupplierDialog, type SupplierRow } from "../supplier-form";

export interface ProductOption { id: number; code: string; name: string; cost: number; stock: number; icon: string; color: string; category: string }
interface Line { productId: number; qty: string; cost: string }

const num = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const costText = (cents: number) => num.format(cents / 100);
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const parseQty = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export function PurchaseForm({ suppliers: initialSuppliers, products }: { suppliers: SupplierRow[]; products: ProductOption[] }) {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [supplierId, setSupplierId] = useState(initialSuppliers.length === 1 ? String(initialSuppliers[0].id) : "");
  const [invoice, setInvoice] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [picker, setPicker] = useState(false);
  const [newSupplier, setNewSupplier] = useState(false);
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [focusId, setFocusId] = useState<number | null>(null);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const parsed = lines.map((l) => {
    const quantity = parseQty(l.qty);
    const unitCost = toCents(l.cost);
    return { ...l, quantity, unitCost, qtyOk: validQuantity(quantity), costOk: validUnitCost(unitCost) };
  });
  const allValid = parsed.length > 0 && parsed.every((l) => l.qtyOk && l.costOk);
  const preview = allValid ? buildPurchase(parsed.map((l) => ({ productId: l.productId, quantity: l.quantity, unitCost: l.unitCost! }))) : null;
  const partialTotal = parsed.reduce((s, l) => s + (l.qtyOk && l.costOk ? l.quantity * l.unitCost! : 0), 0);
  const invoiceOk = normalizeInvoiceRef(invoice) !== null;
  const canSubmit = !!supplierId && invoiceOk && !!preview?.ok && !pending;
  const clientError = !supplierId ? "Elige un proveedor." : !invoiceOk ? `La factura o remisión debe tener al menos ${INVOICE_MIN_LEN} caracteres.` : lines.length === 0 ? "Agrega al menos un producto." : !preview?.ok ? "Revisa las cantidades y costos marcados." : null;
  const error = serverError ?? (touched ? clientError : null);

  function addProduct(p: ProductOption) {
    setFocusId(p.id);
    setServerError(null);
    setLines((ls) => {
      const i = ls.findIndex((l) => l.productId === p.id);
      // Producto repetido: se une a su línea sumando una unidad
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: String(Math.min(PURCHASE_MAX_QTY, (parseQty(l.qty) || 0) + 1)) } : l));
      return [...ls, { productId: p.id, qty: "1", cost: costText(p.cost) }];
    });
    setPicker(false);
  }
  function patch(id: number, v: Partial<Line>) {
    setServerError(null);
    setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, ...v } : l)));
  }

  function submit() {
    setTouched(true);
    setServerError(null);
    if (!canSubmit || !preview?.ok) return;
    start(async () => {
      const total = preview.total;
      const n = preview.lines.reduce((s, l) => s + l.quantity, 0);
      // El error se queda en el resumen, junto al botón
      const r = await toast.promise(createPurchaseAction({ supplierId: Number(supplierId), invoiceRef: invoice, lines: preview.lines.map(({ productId, quantity, unitCost }) => ({ productId, quantity, unitCost })) }), {
        loading: "Registrando compra…", loadingDetail: `Sumando ${n.toLocaleString("es-CO")} unidades al inventario`,
        success: (d) => ({ message: `Compra #${d.purchaseId} registrada`, detail: `${formatMoney(total)} · inventario actualizado`, duration: 6000 }),
        error: () => null,
      });
      if (!r.ok) return setServerError(r.message);
      router.push(`/compras/${r.data.purchaseId}`);
    });
  }

  const supplier = suppliers.find((s) => String(s.id) === supplierId);
  const units = parsed.reduce((s, l) => s + (l.qtyOk ? l.quantity : 0), 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="space-y-4">
        <Card className="p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="supplier">Proveedor</Label>
              <div className="flex gap-2">
                <select
                  id="supplier" value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setServerError(null); }}
                  aria-invalid={touched && !supplierId}
                  className={clsx("h-10 min-w-0 flex-1 rounded-xl border bg-surface-2 px-3 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft", touched && !supplierId ? "border-danger" : "border-line")}
                >
                  <option value="">Elige un proveedor…</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.company ? ` · ${s.company}` : ""}</option>)}
                </select>
                <Button type="button" variant="secondary" onClick={() => setNewSupplier(true)} aria-label="Crear proveedor nuevo" title="Crear proveedor nuevo"><UserPlus className="size-4" /></Button>
              </div>
            </div>
            <div>
              <Label htmlFor="invoice">Factura o remisión</Label>
              <Input
                id="invoice" value={invoice} onChange={(e) => { setInvoice(e.target.value); setServerError(null); }} maxLength={40} placeholder="Ej. FE-10234" autoComplete="off"
                aria-invalid={touched && !invoiceOk} aria-describedby="invoice-hint" className={clsx(touched && !invoiceOk && "border-danger")}
              />
              <p id="invoice-hint" className="mt-1 text-xs text-ink-2">Mínimo {INVOICE_MIN_LEN} caracteres. No se acepta la misma factura dos veces para un proveedor.</p>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <div className="font-semibold">Productos <span className="font-normal text-ink-2">({lines.length})</span></div>
            <Button type="button" size="sm" onClick={() => setPicker(true)}><Plus className="size-4" /> Agregar producto</Button>
          </div>
          {lines.length === 0 ? (
            <Empty icon={<PackagePlus className="size-8" />} title="Sin productos todavía">
              <button type="button" onClick={() => setPicker(true)} className="text-accent">Busca y agrega los productos de la factura</button>
            </Empty>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_132px_170px_110px_36px] gap-3 border-b border-line px-5 py-2 text-xs font-medium text-ink-2 xl:grid">
                <span>Producto</span><span>Cantidad</span><span>Costo unitario</span><span className="text-right">Subtotal</span><span />
              </div>
              <ul className="divide-y divide-line">
                {parsed.map((l) => {
                  const p = byId.get(l.productId)!;
                  const diff = l.costOk ? l.unitCost! - p.cost : 0;
                  return (
                    <li key={l.productId} className="grid grid-cols-[minmax(0,1fr)_36px] items-start gap-x-3 gap-y-3 px-5 py-3 xl:grid-cols-[minmax(0,1fr)_132px_170px_110px_36px]">
                      <div className="flex min-w-0 items-center gap-3 xl:min-h-9">
                        <IconTile name={p.icon} color={p.color} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{p.name}</div>
                          <div className="tabular text-xs text-ink-2">{p.code} · stock {p.stock}{l.qtyOk && <> → <span className="text-ok">{p.stock + l.quantity}</span></>}</div>
                        </div>
                      </div>
                      <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.productId !== l.productId))} className="col-start-2 row-start-1 grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-danger/10 hover:text-danger xl:col-start-5" aria-label={`Quitar ${p.name}`}><Trash2 className="size-4" /></button>
                      <div className="col-span-2 grid grid-cols-2 gap-3 xl:contents">
                        <div className="xl:col-start-2 xl:row-start-1">
                          <label htmlFor={`q-${p.id}`} className="mb-1 block text-xs text-ink-2 xl:sr-only">Cantidad</label>
                          <div className="flex items-center gap-1">
                            <button type="button" className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-2 hover:bg-line/50" aria-label={`Restar una unidad de ${p.name}`} onClick={() => patch(p.id, { qty: String(Math.max(1, (l.qtyOk ? l.quantity : 1) - 1)) })}><Minus className="size-3.5" /></button>
                            <Input
                              id={`q-${p.id}`} inputMode="numeric" value={l.qty} onChange={(e) => patch(p.id, { qty: e.target.value })}
                              autoFocus={focusId === p.id} onFocus={(e) => e.currentTarget.select()}
                              aria-invalid={!l.qtyOk} className={clsx("tabular h-9 min-w-0 px-1 text-center", !l.qtyOk && "border-danger")}
                            />
                            <button type="button" className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-2 hover:bg-line/50" aria-label={`Sumar una unidad de ${p.name}`} onClick={() => patch(p.id, { qty: String(Math.min(PURCHASE_MAX_QTY, (l.qtyOk ? l.quantity : 0) + 1)) })}><Plus className="size-3.5" /></button>
                          </div>
                          {!l.qtyOk && <p className="mt-1 text-xs text-danger">Entero de 1 a 1.000.000</p>}
                        </div>
                        <div className="xl:col-start-3 xl:row-start-1">
                          <label htmlFor={`c-${p.id}`} className="mb-1 block text-xs text-ink-2 xl:sr-only">Costo unitario</label>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-3">$</span>
                            <Input
                              id={`c-${p.id}`} inputMode="decimal" value={l.cost} onChange={(e) => patch(p.id, { cost: formatTyping(e.target.value, 0) })} onFocus={(e) => e.currentTarget.select()}
                              aria-invalid={!l.costOk} aria-describedby={`cc-${p.id}`} className={clsx("tabular h-9 pl-6 text-right", !l.costOk && "border-danger")}
                            />
                          </div>
                          {!l.costOk ? <p id={`cc-${p.id}`} className="mt-1 text-xs text-danger">Mayor que 0 y hasta 9.999.999,99</p> : (
                            <p id={`cc-${p.id}`} className="tabular mt-1 flex flex-wrap items-center justify-end gap-1 text-xs text-ink-2">
                              <span className="sr-only">Costo anterior</span>{formatMoney(p.cost)}
                              <ArrowRight className="size-3 text-ink-3" aria-hidden /><span className="sr-only">nuevo</span>
                              <span className="font-medium text-ink">{formatMoney(l.unitCost!)}</span>
                              {diff !== 0 ? (
                                <Badge tone={diff > 0 ? "danger" : "ok"}>
                                  {diff > 0 ? <ArrowUp className="size-3" aria-label="sube" /> : <ArrowDown className="size-3" aria-label="baja" />}
                                  {p.cost ? `${Math.abs(Math.round((diff / p.cost) * 1000) / 10).toLocaleString("es-CO")} %` : "nuevo"}
                                </Badge>
                              ) : <Badge>igual</Badge>}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="tabular col-span-2 flex justify-between text-sm font-semibold xl:col-span-1 xl:col-start-4 xl:row-start-1 xl:block xl:pt-2 xl:text-right">
                        <span className="font-normal text-ink-2 xl:hidden">Subtotal</span>
                        {l.qtyOk && l.costOk ? formatMoney(l.quantity * l.unitCost!) : "—"}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>
      </div>

      <Card className="p-5 lg:sticky lg:top-6">
        <div className="mb-3 font-semibold">Resumen</div>
        <dl className="tabular space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Proveedor</dt><dd className="truncate text-right">{supplier?.name ?? "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Factura</dt><dd className="truncate text-right">{invoice.trim() || "—"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Productos</dt><dd>{lines.length}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-2">Unidades</dt><dd>{units.toLocaleString("es-CO")}</dd></div>
          <div className="flex justify-between gap-3 border-t border-line pt-3 text-lg font-semibold"><dt>Total</dt><dd>{formatMoney(preview?.ok ? preview.total : partialTotal)}</dd></div>
        </dl>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <Button size="lg" className="mt-4 w-full" onClick={submit} pending={pending} pendingText="Registrando compra…" aria-disabled={!canSubmit}>Registrar compra</Button>
        <p className="mt-3 flex gap-2 text-xs text-ink-2"><Lock className="mt-0.5 size-3.5 shrink-0" />Una vez registrada, la compra no se puede editar ni borrar. Los errores se corrigen con un ajuste de stock en Productos.</p>
      </Card>

      {picker && <ProductPicker products={products} added={new Set(lines.map((l) => l.productId))} onPick={addProduct} onClose={() => setPicker(false)} />}
      {newSupplier && (
        <SupplierDialog
          onClose={() => setNewSupplier(false)}
          onSaved={(s) => { setSuppliers((xs) => [...xs, s].sort((a, b) => a.name.localeCompare(b.name, "es"))); setSupplierId(String(s.id)); setNewSupplier(false); }}
        />
      )}
    </div>
  );
}

function ProductPicker({ products, added, onPick, onClose }: { products: ProductOption[]; added: Set<number>; onPick: (p: ProductOption) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const f = fold(q.trim());
  const list = f ? products.filter((p) => fold(p.name).includes(f) || codeIncludes(p.code, q) || fold(p.category).includes(f)) : products;
  return (
    <Sheet title="Agregar producto" subtitle="Si ya está en la compra, se suma una unidad a su línea." onClose={onClose} wide>
      <div className="sticky top-0 z-10 bg-surface pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <Input
            autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, código o categoría" aria-label="Buscar producto" className="pl-9"
            onKeyDown={(e) => { if (e.key === "Enter" && list.length > 0) { e.preventDefault(); onPick(list[0]); } }}
          />
        </div>
      </div>
      {list.length === 0 ? <Empty title="Sin resultados">Prueba con otro nombre o código.</Empty> : (
        <ul className="space-y-0.5" aria-label="Productos">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface-2 active:bg-line/40">
                <IconTile name={p.icon} color={p.color} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="tabular text-xs text-ink-2">{p.code} · {p.category} · stock {p.stock}</div>
                </div>
                <div className="tabular text-right text-xs text-ink-2">Costo<br /><span className="text-sm text-ink">{formatMoney(p.cost)}</span></div>
                {added.has(p.id) && <Badge tone="accent">En la compra</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
