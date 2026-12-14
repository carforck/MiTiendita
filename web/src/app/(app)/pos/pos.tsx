"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Minus, Plus, Printer, ScanBarcode, Search, ShoppingCart, Tablet, Trash2, User, X } from "lucide-react";
import { Clock } from "@/components/clock";
import { Keypad } from "@/components/keypad";
import { CameraScanner, beep, useScannerGun } from "@/components/barcode";
import { CustomerQuickCreate } from "@/app/(app)/clientes/quick-create";
import { setTabletMode, useTabletMode } from "@/components/tablet-mode";
import Link from "next/link";
import { checkoutAction } from "@/app/actions";
import { Badge, Button, Input } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { MoneyInput } from "@/components/money-input";

type Product = { id: number; code: string; name: string; icon: string | null; price: number; stock: number; minStock: number; categoryId: number; imageUrl: string | null };
type Method = { id: number; name: string; kind: "cash" | "other"; icon: string };
type Line = { productId: number; quantity: number };
type Receipt = { saleId: number; total: number; change: number; lines: { name: string; quantity: number; price: number }[]; payments: { name: string; amount: number }[]; at: Date; customer: string };

const STORE_KEY = "mt-pos-cart";
function loadCart(): { lines: Line[]; checkoutId: string; customerId: number | null } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
    if (saved?.checkoutId) return { lines: saved.lines ?? [], checkoutId: saved.checkoutId, customerId: saved.customerId ?? null };
  } catch {}
  return { lines: [], checkoutId: crypto.randomUUID(), customerId: null };
}

export function Pos(props: {
  products: Product[];
  categories: { id: number; name: string; icon: string; color: string }[];
  methods: Method[];
  customers: { id: number; name: string; docId: string | null }[];
  cashOpen: boolean;
  canDiscount: boolean;
  cashier: string;
}) {
  const { products, methods } = props;
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const catById = useMemo(() => new Map(props.categories.map((c) => [c.id, c])), [props.categories]);
  const look = (p: Product) => { const c = catById.get(p.categoryId); return { name: p.icon ?? c?.icon ?? "package", color: c?.color ?? "gray", image: p.imageUrl }; };
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<number | null>(null);
  // El carrito y su checkoutId sobreviven a una recarga: reenviar el cobro no duplica la venta (R16)
  const [saved] = useState(loadCart);
  const [lines, setLines] = useState<Line[]>(saved.lines);
  const [checkoutId, setCheckoutId] = useState<string>(saved.checkoutId);
  const [customerId, setCustomerId] = useState<number | null>(saved.customerId);
  const [paying, setPaying] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const tablet = useTabletMode();

  useEffect(() => {
    if (checkoutId) localStorage.setItem(STORE_KEY, JSON.stringify({ lines, checkoutId, customerId }));
  }, [lines, checkoutId, customerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "F9" && lines.length && props.cashOpen) { e.preventDefault(); setPaying(true); }
      if (e.key === "Escape") setPaying(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lines.length, props.cashOpen]);

  const inCart = (id: number) => lines.find((l) => l.productId === id)?.quantity ?? 0;
  const add = (p: Product, qty = 1) => {
    if (inCart(p.id) + qty > p.stock) return toast(`Sin stock suficiente de ${p.name}`);
    setLines((ls) => (ls.some((l) => l.productId === p.id) ? ls.map((l) => (l.productId === p.id ? { ...l, quantity: l.quantity + qty } : l)) : [...ls, { productId: p.id, quantity: qty }]));
  };
  const setQty = (id: number, q: number) => {
    const p = byId.get(id)!;
    if (q > p.stock) return toast(`Solo hay ${p.stock} de ${p.name}`);
    setLines((ls) => (q <= 0 ? ls.filter((l) => l.productId !== id) : ls.map((l) => (l.productId === id ? { ...l, quantity: q } : l))));
  };
  function toast(m: string) {
    setFlash(m);
    setTimeout(() => setFlash(null), 2200);
  }
  const [scanning, setScanning] = useState(false);
  // Código leído por pistola, cámara o Enter en el buscador
  const onCode = (raw: string) => {
    const code = raw.trim();
    const p = products.find((x) => x.code === code);
    if (!p) { beep(false); toast(`Código ${code} no registrado`); return; }
    if (inCart(p.id) + 1 > p.stock) { beep(false); toast(`Sin stock suficiente de ${p.name}`); return; }
    beep();
    add(p);
    toast(`Agregado: ${p.name}`);
  };
  useScannerGun(onCode, !paying && !receipt);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => (cat === null || p.categoryId === cat) && (!q || p.name.toLowerCase().includes(q) || p.code.includes(q)));
  }, [products, query, cat]);

  const total = lines.reduce((s, l) => s + l.quantity * (byId.get(l.productId)?.price ?? 0), 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);

  const onSearchEnter = () => {
    // Lector de código de barras: código exacto → agrega directo
    const q = query.trim();
    if (products.some((p) => p.code === q)) { onCode(q); setQuery(""); return; }
    if (filtered.length === 1) { add(filtered[0]); setQuery(""); return; }
    if (/^\d{6,}$/.test(q)) { onCode(q); setQuery(""); }
  };

  const done = (r: Receipt) => {
    setReceipt(r);
    setPaying(false);
    setLines([]);
    setCustomerId(null);
    setCheckoutId(crypto.randomUUID());
  };

  const cart = (
    <CartPanel
      lines={lines} byId={byId} total={total} count={count} setQty={setQty}
      customers={props.customers} customerId={customerId} setCustomerId={setCustomerId}
      onPay={() => setPaying(true)} cashOpen={props.cashOpen} onClear={() => setLines([])} look={look} tablet={tablet}
    />
  );

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 space-y-3 border-b border-line bg-glass px-4 pb-3 pt-4 backdrop-blur-xl md:px-6 md:pt-6">
          {!props.cashOpen && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-warn/12 px-4 py-2.5 text-sm text-warn">
              <span>Tu caja está cerrada. Ábrela para poder cobrar.</span>
              <Link href="/caja" className="font-semibold underline-offset-2 hover:underline">Abrir caja</Link>
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[13px] text-ink-2">Hola, {props.cashier.split(" ")[0]} 👋</div>
              <h1 className={clsx("font-semibold tracking-tight", tablet ? "text-[26px]" : "text-[22px]")}>¿Qué llevamos hoy?</h1>
              <Clock variant="compact" className="mt-0.5 block sm:hidden" />
            </div>
            <div className="flex items-center gap-3">
              <Clock variant="hero" className="hidden md:block" />
              <button
                onClick={() => setTabletMode(!tablet)}
                aria-pressed={tablet}
                title="Modo tablet: botones grandes y teclado numérico en pantalla"
                className={clsx("flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition", tablet ? "border-accent bg-accent text-white" : "border-line bg-surface text-ink-2 hover:text-ink")}
              >
                <Tablet className="size-4" /> <span className="hidden lg:inline">Modo tablet</span>
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
              placeholder="Buscar producto o escanear código  (F2)"
              className={clsx("pl-9 pr-10", tablet ? "h-14 rounded-2xl text-[17px]" : "h-11 text-[15px]")}
              autoFocus
              aria-label="Buscar producto"
            />
            <button type="button" onClick={() => setScanning(true)} aria-label="Escanear con la cámara" title="Escanear con la cámara" className="absolute right-1.5 top-1/2 grid -translate-y-1/2 place-items-center rounded-xl bg-accent-soft px-2.5 py-1.5 text-accent hover:bg-accent hover:text-white">
              <ScanBarcode className="size-5" />
            </button>
          </div>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            <Chip active={cat === null} onClick={() => setCat(null)}><IconTile name="package" color="gray" size="sm" solid={cat === null} className="!size-6 !rounded-full" /> Todo</Chip>
            {props.categories.map((c) => (
              <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
                <IconTile name={c.icon} color={c.color} size="sm" solid={cat === c.id} className="!size-6 !rounded-full" /> {c.name}
              </Chip>
            ))}
          </div>
        </header>

        <div className={clsx("grid flex-1 auto-rows-min gap-3 overflow-y-auto p-4 pb-28 md:p-6", tablet ? "grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-4" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5")}>
          {filtered.map((p) => {
            const q = inCart(p.id);
            const out = p.stock - q <= 0;
            return (
              <button
                key={p.id}
                onClick={() => add(p)}
                disabled={p.stock === 0}
                className={clsx(
                  "group relative flex flex-col rounded-2xl border bg-surface text-left shadow-card transition active:scale-[0.97] disabled:opacity-45", tablet ? "p-4" : "p-3.5",
                  q ? "border-accent ring-2 ring-accent-soft" : "border-line hover:border-ink-3/50",
                )}
              >
                {q > 0 && <span className="tabular absolute right-2.5 top-2.5 grid min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white">{q}</span>}
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto propia ya reducida
                  <img src={p.imageUrl} alt="" loading="lazy" decoding="async" className="-mx-1 -mt-1 mb-2.5 aspect-[4/3] w-[calc(100%+0.5rem)] rounded-xl bg-white object-contain" />
                ) : <IconTile {...look(p)} size="lg" className="mb-3" />}
                <div className={clsx("line-clamp-2 font-medium", tablet ? "min-h-12 text-[16px] leading-6" : "min-h-10 text-[14px] leading-5")}>{p.name}</div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <span className="tabular text-[15px] font-semibold">{formatMoney(p.price)}</span>
                  {p.stock === 0 ? <Badge tone="danger">Agotado</Badge> : out ? <Badge tone="warn">Máx.</Badge> : p.stock <= p.minStock ? <Badge tone="warn">{p.stock}</Badge> : <span className="tabular text-xs text-ink-3">{p.stock}</span>}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && <p className="col-span-full py-12 text-center text-sm text-ink-2">Sin resultados para “{query}”.</p>}
        </div>
      </section>

      {/* Carrito: panel fijo en escritorio, hoja inferior en móvil */}
      <aside className="hidden w-[360px] shrink-0 border-l border-line bg-surface lg:flex xl:w-[380px]">{cart}</aside>
      {lines.length > 0 && (
        <button onClick={() => setCartOpen(true)} className={clsx("fixed bottom-20 z-20 flex items-center justify-between rounded-2xl bg-accent px-5 text-white shadow-lg shadow-accent/30 md:bottom-6 md:left-[calc(15rem+1.5rem)] lg:hidden", tablet ? "inset-x-4 h-16" : "inset-x-4 h-14")}>
          <span className="flex items-center gap-2 font-medium"><ShoppingCart className="size-5" /> {count} {count === 1 ? "artículo" : "artículos"}</span>
          <span className="tabular text-lg font-semibold">{formatMoney(total)}</span>
        </button>
      )}
      {cartOpen && (
        <Sheet onClose={() => setCartOpen(false)}>{cart}</Sheet>
      )}

      {paying && (
        <PayDialog
          total={total} methods={methods} canDiscount={props.canDiscount} tablet={tablet}
          onClose={() => setPaying(false)}
          onPay={async (payments, orderDiscount) => {
            const r = await checkoutAction({ checkoutId, items: lines, payments, orderDiscount, customerId });
            if (!r.ok) return r.message;
            const cust = props.customers.find((c) => c.id === customerId)?.name ?? "Consumidor final";
            done({
              saleId: r.data.saleId, total: r.data.total, change: r.data.change, at: new Date(), customer: cust,
              lines: lines.map((l) => ({ name: byId.get(l.productId)!.name, quantity: l.quantity, price: byId.get(l.productId)!.price })),
              payments: payments.map((p) => ({ name: methods.find((m) => m.id === p.methodId)!.name, amount: p.amount })),
            });
            setCartOpen(false);
            return null;
          }}
        />
      )}
      {receipt && <ReceiptDialog r={receipt} cashier={props.cashier} onClose={() => { setReceipt(null); searchRef.current?.focus(); }} />}
      {scanning && <CameraScanner onClose={() => setScanning(false)} onDetected={(c) => { setScanning(false); onCode(c); }} />}
      {flash && <div role="status" className="fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg">{flash}</div>}
    </div>
  );
}

function Chip({ active, ...p }: React.ComponentProps<"button"> & { active: boolean }) {
  return <button aria-pressed={active} className={clsx("flex h-9 shrink-0 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[13px] font-medium transition", active ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink-3")} {...p} />;
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] rounded-t-[24px] bg-surface shadow-2xl">
        <div className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line" />
        {children}
      </div>
    </div>
  );
}

function CartPanel(p: {
  lines: Line[]; byId: Map<number, Product>; total: number; count: number; setQty: (id: number, q: number) => void;
  customers: { id: number; name: string; docId: string | null }[]; customerId: number | null; setCustomerId: (n: number | null) => void;
  onPay: () => void; cashOpen: boolean; onClear: () => void; look: (p: Product) => { name: string; color: string }; tablet: boolean;
}) {
  const btn = p.tablet ? "size-11" : "size-8";
  return (
    <div className="flex w-full flex-col pt-4">
      <div className="flex items-center justify-between px-5 pb-3">
        <h2 className="text-lg font-semibold">Venta actual</h2>
        {p.lines.length > 0 && <button onClick={p.onClear} className="flex items-center gap-1 text-[13px] text-danger"><Trash2 className="size-3.5" /> Vaciar</button>}
      </div>
      <div className="flex items-center gap-2 px-5 pb-3">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 text-sm">
          <User className="size-4 text-ink-3" />
          <select value={p.customerId ?? ""} onChange={(e) => p.setCustomerId(e.target.value ? Number(e.target.value) : null)} className="h-10 flex-1 bg-transparent outline-none" aria-label="Cliente">
            <option value="">Consumidor final</option>
            {p.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <CustomerQuickCreate onCreated={(c) => p.setCustomerId(c.id)} />
      </div>
      <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
        {p.lines.length === 0 && <li className="py-16 text-center text-sm text-ink-2"><ShoppingCart className="mx-auto mb-2 size-8 text-ink-3" strokeWidth={1.4} />Toca un producto para agregarlo</li>}
        {p.lines.map((l) => {
          const prod = p.byId.get(l.productId)!;
          return (
            <li key={l.productId} className="flex items-center gap-3 py-3">
              <IconTile {...p.look(prod)} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{prod.name}</div>
                <div className="tabular text-xs text-ink-2">{formatMoney(prod.price)} c/u</div>
              </div>
              <div className="flex items-center rounded-full bg-surface-2 ring-1 ring-line">
                <button className={clsx("grid place-items-center text-ink-2", btn)} onClick={() => p.setQty(l.productId, l.quantity - 1)} aria-label="Quitar uno"><Minus className="size-3.5" /></button>
                <span className="tabular w-7 text-center text-sm font-semibold">{l.quantity}</span>
                <button className={clsx("grid place-items-center text-ink-2", btn)} onClick={() => p.setQty(l.productId, l.quantity + 1)} aria-label="Agregar uno"><Plus className="size-3.5" /></button>
              </div>
              <div className="tabular w-20 text-right text-sm font-semibold">{formatMoney(prod.price * l.quantity)}</div>
            </li>
          );
        })}
      </ul>
      <div className="space-y-3 border-t border-line p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between">
          <span className="text-ink-2">Total · {p.count} art.</span>
          <span className="tabular text-3xl font-semibold tracking-tight">{formatMoney(p.total)}</span>
        </div>
        <Button size="lg" className={clsx("w-full", p.tablet && "h-16 rounded-2xl text-lg")} disabled={!p.lines.length || !p.cashOpen} onClick={p.onPay}>
          Cobrar <kbd className="rounded bg-white/20 px-1.5 text-xs font-normal">F9</kbd>
        </Button>
      </div>
    </div>
  );
}

function PayDialog({ total, methods, canDiscount, tablet, onClose, onPay }: {
  total: number; methods: Method[]; canDiscount: boolean; tablet: boolean; onClose: () => void;
  onPay: (payments: { methodId: number; amount: number }[], orderDiscount: number) => Promise<string | null>;
}) {
  const cashId = methods.find((m) => m.kind === "cash")?.id ?? methods[0]?.id;
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [discount, setDiscount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [active, setActive] = useState<number>(cashId);
  const disc = canDiscount ? toCents(discount || "0") ?? 0 : 0;
  const due = Math.max(total - disc, 0);
  const paid = Object.values(amounts).reduce((s, v) => s + (toCents(v || "0") ?? 0), 0);
  const change = Math.max(paid - due, 0);
  const missing = Math.max(due - paid, 0);
  const set = (id: number, v: string) => setAmounts((a) => ({ ...a, [id]: formatTyping(v, 0) }));
  const quick = [...new Set([due, ...[1000, 2000, 5000, 10000, 20000, 50000, 100000].map((b) => Math.ceil(due / (b * 100)) * b * 100)])].filter((v) => v >= due).sort((a, b) => a - b).slice(0, 4);

  const submit = () =>
    start(async () => {
      setError(null);
      const payments = Object.entries(amounts).map(([id, v]) => ({ methodId: Number(id), amount: toCents(v || "0") ?? -1 })).filter((p) => p.amount !== 0);
      const err = await onPay(payments, disc);
      if (err) setError(err);
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-labelledby="pay-title" className={clsx("relative max-h-[96dvh] w-full overflow-y-auto rounded-t-[24px] bg-surface p-6 shadow-2xl sm:rounded-[24px]", tablet ? "max-w-3xl" : "max-w-md")}>
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        <h2 id="pay-title" className="text-center text-sm text-ink-2">Total a cobrar</h2>
        <div className="tabular mt-1 text-center text-[40px] font-semibold tracking-tight">{formatMoney(due)}</div>
        {disc > 0 && <div className="tabular text-center text-xs text-ink-2">Antes {formatMoney(total)} · descuento {formatMoney(disc)}</div>}

        <div className={clsx(tablet && "mt-2 grid gap-6 md:grid-cols-2")}>
        <div>
        <div className="mt-5 space-y-2">
          {methods.map((m) => (
            <label key={m.id} onClick={() => setActive(m.id)} className={clsx("flex items-center gap-3 rounded-xl border pl-2.5 pr-3 transition", tablet && active === m.id ? "border-accent ring-4 ring-accent-soft" : amounts[m.id] ? "border-accent bg-accent-soft/50" : "border-line")}>
              <IconTile name={m.icon} color={m.kind === "cash" ? "green" : m.icon === "credit-card" ? "indigo" : "teal"} size="sm" />
              <span className="w-28 text-sm font-medium">{m.name}</span>
              <input
                placeholder="0" value={amounts[m.id] ?? ""} onChange={(e) => set(m.id, e.target.value)}
                className={clsx("tabular min-w-0 flex-1 bg-transparent text-right font-medium outline-none", tablet ? "h-14 text-[20px]" : "h-11 text-[17px]")} aria-label={`Monto en ${m.name}`}
                autoFocus={!tablet && m.id === cashId} readOnly={tablet} inputMode={tablet ? "none" : "numeric"} onFocus={() => setActive(m.id)}
              />
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {quick.map((v) => (
            <button key={v} onClick={() => { setAmounts({ [cashId]: formatTyping(String(Math.round(v / 100)), 0) }); setActive(cashId); }} className={clsx("tabular rounded-full border border-line font-medium hover:border-accent hover:text-accent", tablet ? "px-4 py-2.5 text-[15px]" : "px-3 py-1.5 text-[13px]")}>
              {v === due ? "Exacto" : formatMoney(v)}
            </button>
          ))}
        </div>
        {canDiscount && (
          <label className="mt-3 flex items-center justify-between gap-3 text-sm text-ink-2">
            Descuento a la venta
            <div className="w-40"><MoneyInput value={discount} onValue={setDiscount} placeholder="0" maxCents={total} className="h-9" aria-label="Descuento a la venta" /></div>
          </label>
        )}

        </div>
        {tablet && (
          <div className="mt-5">
            <div className="mb-2 text-[13px] text-ink-2">Digitando: <span className="font-semibold text-ink">{methods.find((m) => m.id === active)?.name}</span></div>
            <Keypad value={(amounts[active] ?? "").replace(/\D/g, "")} onChange={(v) => set(active, v)} />
          </div>
        )}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-surface-2 p-3"><div className="text-xs text-ink-2">Recibido</div><div className="tabular text-lg font-semibold">{formatMoney(paid)}</div></div>
          <div className={clsx("rounded-xl p-3", missing ? "bg-danger/10" : "bg-ok/12")}>
            <div className="text-xs text-ink-2">{missing ? "Falta" : "Vuelto"}</div>
            <div className={clsx("tabular text-lg font-semibold", missing ? "text-danger" : "text-ok")}>{formatMoney(missing || change)}</div>
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-center text-sm text-danger">{error}</p>}
        <Button size="lg" className={clsx("mt-5 w-full", tablet && "h-16 rounded-2xl text-lg")} disabled={pending || missing > 0} onClick={submit}>
          {pending ? "Registrando…" : <><Check className="size-5" /> Confirmar cobro</>}
        </Button>
      </div>
    </div>
  );
}

function ReceiptDialog({ r, cashier, onClose }: { r: Receipt; cashier: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="no-print absolute inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="relative w-full max-w-sm rounded-[24px] bg-surface p-6 shadow-2xl print:shadow-none">
        <div className="no-print mb-4 flex flex-col items-center text-center">
          <div className="mb-2 grid size-12 place-items-center rounded-full bg-ok text-white"><Check className="size-6" strokeWidth={3} /></div>
          <div className="text-lg font-semibold">Venta registrada</div>
          {r.change > 0 && <div className="tabular mt-1 text-2xl font-semibold text-ok">Vuelto {formatMoney(r.change)}</div>}
        </div>
        {/* Ticket 80 mm */}
        <div id="ticket" className="tabular mx-auto w-full max-w-[300px] rounded-xl border border-dashed border-line p-4 font-mono text-[12px] leading-5">
          <div className="text-center font-semibold">MiTiendita</div>
          <div className="text-center">Venta #{r.saleId} · {r.at.toLocaleString("es-CO")}</div>
          <div className="text-center">Atendió: {cashier} · {r.customer}</div>
          <hr className="my-2 border-dashed border-line" />
          {r.lines.map((l, i) => (
            <div key={i} className="flex justify-between gap-2"><span className="truncate">{l.quantity} × {l.name}</span><span>{formatMoney(l.quantity * l.price)}</span></div>
          ))}
          <hr className="my-2 border-dashed border-line" />
          <div className="flex justify-between font-semibold"><span>TOTAL</span><span>{formatMoney(r.total)}</span></div>
          {r.payments.map((p, i) => <div key={i} className="flex justify-between"><span>{p.name}</span><span>{formatMoney(p.amount)}</span></div>)}
          {r.change > 0 && <div className="flex justify-between"><span>Vuelto</span><span>{formatMoney(r.change)}</span></div>}
          <div className="mt-2 text-center">¡Gracias por su compra!</div>
        </div>
        <div className="no-print mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Button>
          <Button onClick={onClose} autoFocus>Nueva venta</Button>
        </div>
      </div>
    </div>
  );
}
