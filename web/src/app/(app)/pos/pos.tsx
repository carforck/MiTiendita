"use client";
import { uuid } from "@/lib/uuid";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { CirclePause, Coins, Keyboard, Minus, Play, Plus, ScanBarcode, Search, ShoppingCart, Trash2, User, X } from "lucide-react";
import { Clock } from "@/components/clock";
import { CameraScanner, beep, useScannerGun } from "@/components/barcode";
import { notifyShift, ShiftBar, ShiftStrip } from "@/components/shift-bar";
import { CustomerQuickCreate } from "@/app/(app)/clientes/quick-create";
import { useTabletMode } from "@/components/tablet-mode";
import { Lottie } from "@/components/lottie";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkoutAction } from "@/app/actions";
import { Badge, Button, Input } from "@/components/ui";
import { AssistantButton, type CartApi } from "@/components/assistant";
import { assistantOutcomeAction } from "@/app/(app)/assistant-actions";
import { IconTile } from "@/components/icons";
import { formatMoney } from "@/domain/money";
import { codeIncludes, normalizeCode, sameCode } from "@/domain/products";
import { toast } from "@/components/toast";
import type { ReceiptCustomer, ReceiptData } from "@/components/receipt";
import { Sheet as BaseSheet } from "@/components/sheet";
import { heldOf, holdCart, parseHeld, takeHeld, type HeldCart } from "@/domain/held-carts";
import { PayDialog, type PayMethod } from "./pay-dialog";
import { QuickSaleSheet, type QuickItem } from "./quick-sale";
import { SaleDone } from "./sale-done";

type Product = { id: number; code: string; name: string; icon: string | null; price: number; stock: number; minStock: number; categoryId: number; imageUrl: string | null; aliases?: string[] };
type Method = PayMethod;
/** Línea del carrito. La venta rápida (sin producto) lleva `quick` y un productId negativo solo para identificarla aquí. */
type Line = { productId: number; quantity: number; quick?: QuickItem };
type Receipt = ReceiptData & { buyer: ReceiptCustomer };
type Customer = { id: number; name: string; docId: string | null; phone: string | null; creditEnabled?: boolean; creditLimit?: number; creditBalance?: number };

const STORE_KEY = "mt-pos-cart";
const HELD_KEY = "mt-pos-held";
const validLine = (l: unknown): l is Line => {
  const x = l as Line;
  return !!x && Number.isInteger(x.productId) && Number.isInteger(x.quantity) && x.quantity > 0
    && (x.quick === undefined || (typeof x.quick.name === "string" && Number.isInteger(x.quick.price) && x.quick.price > 0));
};
/** El carrito guardado es de quien lo armó: otro cajero que entre en el mismo equipo empieza vacío. */
function loadCart(owner: string): { lines: Line[]; checkoutId: string; customerId: number | null } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
    if (saved?.checkoutId && saved.owner === owner) return { lines: (saved.lines ?? []).filter(validLine), checkoutId: saved.checkoutId, customerId: saved.customerId ?? null };
  } catch {}
  return { lines: [], checkoutId: uuid(), customerId: null };
}
const nowMs = () => Date.now();
const readHeld = () => parseHeld<Line>(localStorage.getItem(HELD_KEY));
const writeHeld = (all: HeldCart<Line>[]) => { if (all.length) localStorage.setItem(HELD_KEY, JSON.stringify(all)); else localStorage.removeItem(HELD_KEY); };

export function Pos(props: {
  products: Product[];
  categories: { id: number; name: string; icon: string; color: string }[];
  methods: Method[];
  customers: Customer[];
  cashOpen: boolean;
  canDiscount: boolean;
  canCredit?: boolean;
  canExpense?: boolean;
  cashier: string;
  waDirect: boolean;
}) {
  const { products, methods } = props;
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const catById = useMemo(() => new Map(props.categories.map((c) => [c.id, c])), [props.categories]);
  const look = (p: Product) => { const c = catById.get(p.categoryId); return { name: p.icon ?? c?.icon ?? "package", color: c?.color ?? "gray", image: p.imageUrl }; };
  /** Nombre, precio, ícono y tope de una línea, sea producto o venta rápida. */
  const info = (l: Line): LineInfo | null => {
    if (l.quick) {
      const c = l.quick.categoryId ? catById.get(l.quick.categoryId) : undefined;
      return { name: l.quick.name, price: l.quick.price, look: { name: c?.icon ?? "receipt", color: c?.color ?? "gray" }, max: 1000, quick: true };
    }
    const p = byId.get(l.productId);
    return p ? { name: p.name, price: p.price, look: look(p), max: p.stock, quick: false } : null;
  };
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<number | null>(null);
  // El carrito y su checkoutId sobreviven a una recarga: reenviar el cobro no duplica la venta (R16)
  const [saved] = useState(() => loadCart(props.cashier));
  const [lines, setLines] = useState<Line[]>(saved.lines);
  const [checkoutId, setCheckoutId] = useState<string>(saved.checkoutId);
  const [customerId, setCustomerId] = useState<number | null>(saved.customerId);
  const router = useRouter();
  const [paying, setPaying] = useState(false);
  // Cobro abierto por el Ayudante: efectivo prellenado y el registro del comando (confirmado o cancelado)
  const [payPrefill, setPayPrefill] = useState<{ cash: number | "exact" | null; log: Promise<number | null> } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [held, setHeld] = useState<HeldCart<Line>[]>(() => heldOf(readHeld(), props.cashier));
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState(-1); // producto resaltado con las flechas
  const [lineSel, setLineSel] = useState<number | null>(null); // línea del carrito activa (+ − * Supr)
  const [help, setHelp] = useState(false);
  const tablet = useTabletMode();

  useEffect(() => {
    if (!checkoutId) return;
    const next = JSON.stringify({ owner: props.cashier, lines, checkoutId, customerId });
    if (localStorage.getItem(STORE_KEY) !== next) localStorage.setItem(STORE_KEY, next);
  }, [lines, checkoutId, customerId, props.cashier]);

  // Otra pestaña o vista (p. ej. Responsively) cambió el carrito: adoptarlo en vez de pisarlo con uno viejo
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === HELD_KEY) { setHeld(heldOf(readHeld(), props.cashier)); return; }
      if (e.key !== STORE_KEY) return;
      try {
        const s = JSON.parse(e.newValue ?? "null");
        if (!s?.checkoutId || s.owner !== props.cashier) return;
        setLines((s.lines ?? []).filter(validLine)); setCheckoutId(s.checkoutId); setCustomerId(s.customerId ?? null);
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [props.cashier]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); setHelp((h) => !h); }
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      if (e.key === "F4") { e.preventDefault(); document.getElementById("pos-customer")?.focus(); }
      if (e.key === "F9" && !paying && lines.length) { e.preventDefault(); setPayPrefill(null); if (props.cashOpen) setPaying(true); else warnCashClosed(); }
      if (e.key === "F3") { e.preventDefault(); if (!paying) setQuickOpen(true); }
      if (e.key === "Escape") { setPaying(false); setHelp(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lines.length, props.cashOpen, paying]);

  /* ───── Ventas en espera ───── */
  const holdCurrent = (silent = false): boolean => {
    const r = holdCart(readHeld(), { id: checkoutId, owner: props.cashier, lines, customerId, at: nowMs() });
    if (!r.ok) {
      if (!silent) notify(r.error === "vacio" ? "No hay nada que poner en espera" : "Ya tienes demasiadas ventas en espera", "warn", r.error === "maximo" ? "Cobra o descarta alguna antes de apartar otra." : undefined);
      return false;
    }
    writeHeld(r.all);
    setHeld(heldOf(r.all, props.cashier));
    setLines([]); setCustomerId(null); setCheckoutId(uuid()); setLineSel(null); setCartOpen(false);
    return true;
  };
  const putOnHold = () => {
    const n = count, t = total;
    if (holdCurrent()) toast.info("Venta en espera", { id: POS_TOAST.cart, detail: `${n} art. · ${formatMoney(t)}. Retómala desde «En espera».`, duration: 3500 });
  };
  const resume = (id: string) => {
    // Si hay una venta a medias, se aparta primero (se intercambian)
    if (lines.length && !holdCurrent(true)) return notify("No se pudo apartar la venta actual", "warn", "Tienes demasiadas ventas en espera.");
    const { cart: h, all } = takeHeld(readHeld(), id, props.cashier);
    if (!h) { setHeld(heldOf(readHeld(), props.cashier)); return notify("Esa venta en espera ya no está", "warn"); }
    writeHeld(all);
    setHeld(heldOf(all, props.cashier));
    // Productos que se desactivaron mientras tanto se quitan; el stock se revisa al cobrar
    const ok = h.lines.filter((l) => validLine(l) && (l.quick || byId.has(l.productId)));
    setLines(ok); setCustomerId(h.customerId && props.customers.some((c) => c.id === h.customerId) ? h.customerId : null); setCheckoutId(h.id);
    setHeldOpen(false); setLineSel(null);
    if (ok.length < h.lines.length) notify("Venta retomada con cambios", "warn", "Algún producto ya no está disponible y se quitó.");
    else notify("Venta retomada", "success", `${ok.reduce((s, l) => s + l.quantity, 0)} art.`);
  };
  const discardHeld = (id: string) => {
    const { all } = takeHeld(readHeld(), id, props.cashier);
    writeHeld(all);
    setHeld(heldOf(all, props.cashier));
  };
  const addQuick = (q: QuickItem) => {
    const id = Math.min(0, ...lines.map((l) => l.productId)) - 1;
    setLines((ls) => [...ls, { productId: id, quantity: 1, quick: q }]);
    setLineSel(id);
    setQuickOpen(false);
    notify(`Agregado: ${q.name}`, "success", `Venta rápida · ${formatMoney(q.price)}`);
    searchRef.current?.focus();
  };

  // Cobrar con la caja cerrada: explicar qué hacer en vez de un botón muerto
  const requestPay = () => {
    setPayPrefill(null);
    if (props.cashOpen) setPaying(true);
    else warnCashClosed();
  };
  const inCart = (id: number) => lines.find((l) => l.productId === id)?.quantity ?? 0;
  const add = (p: Product, qty = 1) => {
    if (inCart(p.id) + qty > p.stock) return notify(`Sin stock suficiente de ${p.name}`, "warn", p.stock ? `Solo hay ${p.stock} en inventario.` : undefined);
    notify(`Agregado: ${qty > 1 ? `${qty} × ` : ""}${p.name}`, "success", `${inCart(p.id) + qty} en la venta`);
    setLines((ls) => (ls.some((l) => l.productId === p.id) ? ls.map((l) => (l.productId === p.id ? { ...l, quantity: l.quantity + qty } : l)) : [...ls, { productId: p.id, quantity: qty }]));
    setLineSel(p.id);
  };
  const setQty = (id: number, q: number) => {
    const l = lines.find((x) => x.productId === id);
    const i = l && info(l);
    if (!i) return;
    if (q > i.max) return notify(i.quick ? "Cantidad máxima alcanzada" : `Solo hay ${i.max} de ${i.name}`, "warn");
    setLines((ls) => (q <= 0 ? ls.filter((l) => l.productId !== id) : ls.map((l) => (l.productId === id ? { ...l, quantity: q } : l))));
  };
  // Avisos rápidos del carrito: uno a la vez (el nuevo reemplaza al anterior) para no tapar la pantalla
  function notify(m: string, tone: "success" | "warn" | "error", detail?: string) {
    toast[tone](m, { id: POS_TOAST.cart, detail, duration: tone === "success" ? 1800 : 3500 });
  }
  const [scanning, setScanning] = useState(false);
  // Código leído por pistola, cámara o Enter en el buscador
  const onCode = (raw: string, qty = 1) => {
    const code = raw.trim();
    const p = products.find((x) => sameCode(x.code, code));
    if (!p) { beep(false); notify(`Código ${code} no registrado`, "error", "Revisa el código o crea el producto en Productos."); return; }
    if (inCart(p.id) + qty > p.stock) { beep(false); notify(`Sin stock suficiente de ${p.name}`, "warn"); return; }
    beep();
    add(p, qty);
  };
  useScannerGun(onCode, !paying && !receipt && !quickOpen);

  /* ───── Ayudante: maneja ESTE carrito (agregar, quitar, cliente) y abre el cobro de siempre ───── */
  const linesRef = useRef(lines);
  useEffect(() => { linesRef.current = lines; });
  const assistant: CartApi = {
    products, customers: props.customers.map((c) => ({ id: c.id, name: c.name })), cart: lines,
    add: (id, qty) => {
      const p = byId.get(id);
      if (!p) return "Ese producto ya no está disponible.";
      const have = linesRef.current.find((l) => l.productId === id)?.quantity ?? 0;
      if (have + qty > p.stock) return `Sin stock suficiente de ${p.name}${p.stock ? ` (hay ${p.stock})` : ""}.`;
      linesRef.current = have ? linesRef.current.map((l) => (l.productId === id ? { ...l, quantity: l.quantity + qty } : l)) : [...linesRef.current, { productId: id, quantity: qty }];
      setLines(linesRef.current);
      setLineSel(id);
      return null;
    },
    remove: (id, qty) => {
      linesRef.current = linesRef.current.flatMap((l) => (l.productId !== id ? [l] : qty && l.quantity > qty ? [{ ...l, quantity: l.quantity - qty }] : []));
      setLines(linesRef.current);
    },
    clear: () => { linesRef.current = []; setLines([]); },
    setCustomer: (id) => setCustomerId(id),
    snapshot: () => ({ lines: linesRef.current, customerId }),
    restore: (snap) => {
      const s = snap as { lines: Line[]; customerId: number | null } | undefined;
      if (!s) return;
      linesRef.current = s.lines; setLines(s.lines); setCustomerId(s.customerId);
    },
    pay: (cash, log) => {
      if (!linesRef.current.length) return "La venta está vacía: primero dime qué lleva.";
      if (!props.cashOpen) return "Tu caja está cerrada. Ábrela en Caja para poder cobrar.";
      setPayPrefill({ cash, log });
      setPaying(true);
      return null;
    },
  };
  const closePay = () => {
    if (payPrefill) void payPrefill.log.then((id) => { if (id) void assistantOutcomeAction(id, "cancelled"); });
    setPayPrefill(null);
    setPaying(false);
  };

  const activeLine = lineSel !== null && lines.some((l) => l.productId === lineSel) ? lineSel : lines.at(-1)?.productId ?? null;
  // Teclado físico sin foco en un campo (p. ej. tras tocar un producto con el mouse):
  // +/−/Supr manejan la línea activa y cualquier otra tecla imprimible va al buscador.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paying || receipt || help || quickOpen || heldOpen || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      const line = activeLine === null ? undefined : lines.find((l) => l.productId === activeLine);
      if (line && (e.key === "+" || e.key === "-" || e.key === "Delete")) {
        e.preventDefault();
        setQty(line.productId, e.key === "+" ? line.quantity + 1 : e.key === "-" ? line.quantity - 1 : 0);
        return;
      }
      if (e.key.length === 1 || e.key === "Backspace") searchRef.current?.focus(); // el carácter cae en el buscador
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => (cat === null || p.categoryId === cat) && (!q || p.name.toLowerCase().includes(q) || codeIncludes(p.code, q)));
  }, [products, query, cat]);

  const total = lines.reduce((s, l) => s + l.quantity * (info(l)?.price ?? 0), 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);

  const cols = () => (gridRef.current ? getComputedStyle(gridRef.current).gridTemplateColumns.split(" ").length : 1);
  const moveSel = (to: number) => {
    const n = Math.max(-1, Math.min(filtered.length - 1, to));
    setSel(n);
    if (n >= 0) gridRef.current?.children[n]?.scrollIntoView({ block: "nearest" });
  };

  const onSearchEnter = () => {
    const raw = query.trim();
    // "*6" → la línea activa queda en 6 unidades
    const setTo = raw.match(/^\*(\d{1,4})$/);
    if (setTo) { if (activeLine !== null) setQty(activeLine, Number(setTo[1])); setQuery(""); return; }
    // "3*7702…" o "3*arroz" → agrega 3 unidades
    const mult = raw.match(/^(\d{1,3})\*(.+)$/);
    const qty = mult ? Number(mult[1]) : 1;
    const q = mult ? mult[2].trim() : raw;
    if (sel >= 0 && filtered[sel] && !mult) { add(filtered[sel]); setQuery(""); setSel(-1); return; }
    if (products.some((p) => sameCode(p.code, q))) { onCode(q, qty); setQuery(""); return; }
    const hits = mult ? products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) || codeIncludes(p.code, q)) : filtered;
    if (hits.length === 1) { add(hits[0], qty); setQuery(""); setSel(-1); return; }
    // Parece un código (pistola o tecleado, con o sin espacios/guiones/puntos) y no existe: avisa en vez de quedarse callado
    if (/^[\d\s.\-/]{6,}$/.test(q) && normalizeCode(q).length >= 6) { onCode(q, qty); setQuery(""); return; }
    if (hits.length > 1 && sel < 0) moveSel(0); // varias coincidencias: elige con las flechas
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const empty = query.trim() === "";
    if (e.key === "Enter") { e.preventDefault(); onSearchEnter(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); moveSel(sel < 0 ? 0 : sel + cols()); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); moveSel(sel - cols()); return; }
    if (sel >= 0 && e.key === "ArrowRight") { e.preventDefault(); moveSel(sel + 1); return; }
    if (sel >= 0 && e.key === "ArrowLeft") { e.preventDefault(); moveSel(sel - 1); return; }
    if (e.key === "Escape") { setQuery(""); setSel(-1); return; }
    if (!empty) return;
    // Con el buscador vacío, las teclas manejan la línea activa del carrito
    if (e.key === "?") { e.preventDefault(); setHelp(true); return; }
    if (activeLine === null) return;
    const line = lines.find((l) => l.productId === activeLine)!;
    if (e.key === "+") { e.preventDefault(); setQty(activeLine, line.quantity + 1); }
    if (e.key === "-") { e.preventDefault(); setQty(activeLine, line.quantity - 1); }
    if (e.key === "Delete") { e.preventDefault(); setQty(activeLine, 0); }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const i = lines.findIndex((l) => l.productId === activeLine);
      const next = lines[Math.max(0, Math.min(lines.length - 1, i + (e.key === "PageUp" ? -1 : 1)))];
      setLineSel(next.productId);
    }
  };

  const done = (r: Receipt) => {
    notifyShift();
    setReceipt(r);
    setPaying(false);
    setLines([]);
    setCustomerId(null);
    setCheckoutId(uuid());
  };

  const cart = (
    <CartPanel
      lines={lines} info={info} total={total} count={count} setQty={setQty}
      customers={props.customers} customerId={customerId} setCustomerId={setCustomerId}
      onPay={requestPay} cashOpen={props.cashOpen} onClear={() => setLines([])} tablet={tablet} activeLine={activeLine} onSelectLine={setLineSel}
      onHold={putOnHold}
    />
  );

  return (
    <div className="flex h-[calc(100dvh-var(--app-top)-6rem)] min-h-0 flex-col overflow-hidden md:h-dvh lg:flex-row">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 space-y-3 border-b border-line bg-glass px-4 pb-3 pt-4 backdrop-blur-xl md:px-6 md:pt-6">
          {!props.cashOpen && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-warn/12 px-4 py-2.5 text-sm text-warn">
              <span id="pos-cash-closed">Tu caja está cerrada. Ábrela para poder cobrar.</span>
              <Link href="/caja" className="font-semibold underline-offset-2 hover:underline">Abrir caja</Link>
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] text-ink-2">Hola, {props.cashier.split(" ")[0]} 👋</div>
              <h1 className={clsx("font-semibold tracking-tight", tablet ? "text-[26px]" : "text-[22px]")}>¿Qué llevamos hoy?</h1>
              <div className="mt-1.5"><ShiftBar /></div>
              <Clock variant="compact" className="mt-0.5 block sm:hidden lg:block 2xl:hidden" />
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {/* Con el carrito al lado (lg) no cabe el reloj grande hasta xl; la hora va en la etiqueta compacta */}
              <Clock variant="hero" className="hidden md:block lg:hidden 2xl:block" />
              <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
                {held.length > 0 && (
                  <button onClick={() => setHeldOpen(true)} title="Ventas en espera"
                    className={clsx("flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-warn/40 bg-warn/12 px-3 text-[13px] font-medium text-[#a35a00] transition hover:bg-warn/20", tablet ? "h-12" : "h-10")}>
                    <CirclePause className="size-4" /> En espera <span className="tabular grid min-w-5 place-items-center rounded-full bg-warn px-1 text-[11px] font-semibold text-white">{held.length}</span>
                  </button>
                )}
                <AssistantButton context="pos" api={assistant} canExpense={!!props.canExpense} cashOpen={props.cashOpen} className={tablet ? "h-12" : "h-10"} />
                <button onClick={() => setQuickOpen(true)} title="Venta rápida por monto (F3)"
                  className={clsx("flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-[13px] font-medium text-ink transition hover:border-accent hover:text-accent", tablet ? "h-12" : "h-10")}>
                  <Coins className="size-4" /> Venta rápida
                </button>
              </div>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSel(-1); }}
              onKeyDown={onSearchKey}
              placeholder="Buscar o escanear  ·  F1 atajos"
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

        <div ref={gridRef} className={clsx("grid flex-1 auto-rows-min gap-3 overflow-y-auto p-4 pb-28 md:p-6 md:pb-28 lg:pb-6", tablet ? "grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-4" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5")}>
          {filtered.map((p, idx) => {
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
                  idx === sel && "outline outline-[3px] outline-offset-2 outline-accent",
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
        <ShiftStrip />
      </section>

      {/* Carrito: panel fijo en escritorio, hoja inferior en móvil */}
      <aside className="hidden w-[360px] shrink-0 border-l border-line bg-surface lg:flex xl:w-[380px]">{cart}</aside>
      {lines.length > 0 && (
        <button onClick={() => setCartOpen(true)} className={clsx("hide-on-kb fixed bottom-20 z-20 flex items-center justify-between rounded-2xl bg-accent px-5 text-white shadow-lg shadow-accent/30 md:bottom-6 md:left-[calc(var(--sb-w)+1.5rem)] lg:hidden", tablet ? "inset-x-4 h-16" : "inset-x-4 h-14")}>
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
          canCredit={props.canCredit}
          customer={(() => {
            const c = props.customers.find((x) => x.id === customerId);
            return c ? { name: c.name, enabled: !!c.creditEnabled, limit: c.creditLimit ?? 0, balance: c.creditBalance ?? 0 } : null;
          })()}
          initialCash={payPrefill?.cash}
          onClose={closePay}
          onPay={async (payments, orderDiscount, credit, adminPin) => {
            const items = lines.filter((l) => !l.quick).map((l) => ({ productId: l.productId, quantity: l.quantity }));
            const quickItems = lines.flatMap((l) => (l.quick ? [{ description: l.quick.name, amount: l.quick.price, quantity: l.quantity, categoryId: l.quick.categoryId }] : []));
            const r = await toast.promise(checkoutAction({ checkoutId, items, quickItems, payments, orderDiscount, customerId, credit }, adminPin), {
              loading: "Cobrando…", loadingDetail: `Registrando la venta de ${formatMoney(total - orderDiscount)}`,
              success: () => null, // lo muestra la pantalla de «Venta lista»
              // El error se muestra dentro del cobro, junto al botón
              error: () => null,
            });
            if (!r.ok) {
              // El saldo o el cupo cambió en otra caja: trae los datos frescos del cliente
              if (r.code.startsWith("credit_")) router.refresh();
              return r.message;
            }
            const buyer = props.customers.find((c) => c.id === customerId) ?? null;
            done({
              saleId: r.data.saleId, total: r.data.total, change: r.data.change, at: new Date(), cashier: props.cashier,
              customer: buyer?.name ?? "Consumidor final", buyer: buyer && { id: buyer.id, name: buyer.name, phone: buyer.phone },
              lines: lines.map((l) => ({ name: info(l)!.name, quantity: l.quantity, price: info(l)!.price })),
              payments: [
                ...payments.map((p) => ({ name: `${methods.find((m) => m.id === p.methodId)!.name}${p.channel ? ` · ${p.channel}` : ""}${p.reference ? ` (${p.reference})` : ""}`, amount: p.amount })),
                ...(credit > 0 ? [{ name: "Fiado (queda debiendo)", amount: credit }] : []),
              ],
            });
            setCartOpen(false);
            if (payPrefill) { void payPrefill.log.then((id) => { if (id) void assistantOutcomeAction(id, "confirmed"); }); setPayPrefill(null); }
            return null;
          }}
        />
      )}
      {receipt && <SaleDone r={receipt} customer={receipt.buyer} waDirect={props.waDirect} onNew={() => { setReceipt(null); searchRef.current?.focus(); }} />}
      {quickOpen && <QuickSaleSheet categories={props.categories} tablet={tablet} onAdd={addQuick} onClose={() => { setQuickOpen(false); searchRef.current?.focus(); }} />}
      {heldOpen && (
        <HeldSheet held={held} info={info} customers={props.customers} current={lines.length > 0} onResume={resume} onDiscard={discardHeld} onClose={() => setHeldOpen(false)} />
      )}
      {help && <ShortcutsHelp onClose={() => { setHelp(false); searchRef.current?.focus(); }} />}
      {scanning && <CameraScanner onClose={() => setScanning(false)} accept={(c) => (products.some((p) => sameCode(p.code, c)) ? null : `Código ${c} no registrado`)} onDetected={(c) => {
        setScanning(false);
        onCode(c);
        // No registrado: el código queda escrito en el buscador para verlo, corregirlo o buscarlo
        if (!products.some((p) => sameCode(p.code, c))) { setQuery(c); setSel(-1); searchRef.current?.focus(); }
      }} />}
    </div>
  );
}

/** Ids fijos para que cada aviso del POS reemplace al anterior del mismo tipo. */
const POS_TOAST = { cart: -101, cash: -102 };
const warnCashClosed = () => toast.warn("Tu caja está cerrada", { detail: "Ábrela en Caja para poder cobrar esta venta.", id: POS_TOAST.cash });

function Chip({ active, ...p }: React.ComponentProps<"button"> & { active: boolean }) {
  return <button aria-pressed={active} className={clsx("flex h-9 shrink-0 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[13px] font-medium transition", active ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink-3")} {...p} />;
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div role="dialog" aria-modal aria-label="Carrito" className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] rounded-t-[24px] bg-surface shadow-2xl">
        <div className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line" />
        {children}
      </div>
    </div>
  );
}

type LineInfo = { name: string; price: number; look: { name: string; color: string; image?: string | null }; max: number; quick: boolean };

function CartPanel(p: {
  lines: Line[]; info: (l: Line) => LineInfo | null; total: number; count: number; setQty: (id: number, q: number) => void;
  customers: Customer[]; customerId: number | null; setCustomerId: (n: number | null) => void;
  onPay: () => void; cashOpen: boolean; onClear: () => void; tablet: boolean;
  activeLine: number | null; onSelectLine: (id: number) => void; onHold: () => void;
}) {
  const btn = p.tablet ? "size-11" : "size-8";
  return (
    <div className="flex w-full flex-col pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-5 pb-3">
        <h2 className="whitespace-nowrap text-lg font-semibold">Venta actual</h2>
        {p.lines.length > 0 && (
          <div className="flex items-center gap-1">
            <button onClick={p.onHold} className={clsx("flex items-center gap-1 rounded-full px-2.5 font-medium text-[#a35a00] hover:bg-warn/12", p.tablet ? "h-11 text-[14px]" : "h-8 text-[13px]")}><CirclePause className="size-4" /> Poner en espera</button>
            <button onClick={p.onClear} className={clsx("flex items-center gap-1 rounded-full px-2.5 text-danger hover:bg-danger/10", p.tablet ? "h-11 text-[14px]" : "h-8 text-[13px]")}><Trash2 className="size-3.5" /> Vaciar</button>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 px-5 pb-3">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 text-sm">
          <User className="size-4 text-ink-3" />
          <select id="pos-customer" value={p.customerId ?? ""} onChange={(e) => p.setCustomerId(e.target.value ? Number(e.target.value) : null)} className="h-10 flex-1 bg-transparent outline-none" aria-label="Cliente">
            <option value="">Consumidor final</option>
            {p.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <CustomerQuickCreate onCreated={(c) => p.setCustomerId(c.id)} />
      </div>
      <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
        {p.lines.length === 0 && <li className="py-8 text-center text-sm text-ink-2"><Lottie src="/lottie/elegir.json" className="mx-auto mb-1 size-36 scale-[1.6]" />Toca o escanea un producto para empezar</li>}
        {p.lines.map((l) => {
          const prod = p.info(l);
          if (!prod) return null;
          return (
            <li key={l.productId} onClick={() => p.onSelectLine(l.productId)} aria-current={p.activeLine === l.productId || undefined} className={clsx("-mx-2 flex items-center gap-3 rounded-xl px-2 py-3", p.activeLine === l.productId && p.lines.length > 1 && "bg-accent-soft/60")}>
              <IconTile {...prod.look} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{prod.name}</div>
                <div className="tabular truncate text-xs text-ink-2">{prod.quick ? <>Venta rápida · {formatMoney(prod.price)}</> : <>{formatMoney(prod.price)} c/u</>}</div>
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
        <Button size="lg" className={clsx("w-full", p.tablet && "h-16 rounded-2xl text-lg")} disabled={!p.lines.length} onClick={p.onPay} aria-describedby={p.cashOpen ? undefined : "pos-cash-closed"}>
          Cobrar <kbd className="rounded bg-white/20 px-1.5 text-xs font-normal">F9</kbd>
        </Button>
      </div>
    </div>
  );
}

/** Ventas en espera del cajero: retomar (si hay una a medias, se intercambian) o descartar. */
function HeldSheet({ held, info, customers, current, onResume, onDiscard, onClose }: {
  held: HeldCart<Line>[]; info: (l: Line) => LineInfo | null; customers: Customer[]; current: boolean;
  onResume: (id: string) => void; onDiscard: (id: string) => void; onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <BaseSheet title="Ventas en espera" subtitle={current ? "La venta actual quedará en espera al retomar otra." : "Toca una para seguir cobrándola."} onClose={onClose}>
      {held.length === 0 && <p className="py-6 text-center text-sm text-ink-2">No tienes ventas en espera.</p>}
      <ul className="space-y-2">
        {held.map((h) => {
          const n = h.lines.reduce((s, l) => s + l.quantity, 0);
          const t = h.lines.reduce((s, l) => s + l.quantity * (info(l)?.price ?? 0), 0);
          const names = h.lines.map((l) => info(l)?.name).filter(Boolean).join(", ");
          const who = customers.find((c) => c.id === h.customerId)?.name ?? "Consumidor final";
          return (
            <li key={h.id} className="rounded-2xl border border-line p-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{who}</span>
                    <span className="tabular shrink-0 text-base font-semibold">{formatMoney(t)}</span>
                  </div>
                  <div className="truncate text-xs text-ink-2">{n} art. · {names}</div>
                  <div className="text-[11px] text-ink-3">En espera desde las {new Date(h.at).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}</div>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Button className="flex-1" onClick={() => onResume(h.id)}><Play className="size-4" /> Retomar</Button>
                {confirm === h.id
                  ? <Button variant="danger" onClick={() => { onDiscard(h.id); setConfirm(null); }}>¿Descartar?</Button>
                  : <Button variant="ghost" onClick={() => setConfirm(h.id)} aria-label="Descartar venta en espera"><Trash2 className="size-4" /></Button>}
              </div>
            </li>
          );
        })}
      </ul>
    </BaseSheet>
  );
}

const SHORTCUTS: [string, string][] = [
  ["F2", "Ir al buscador"], ["↑ ↓ ← →", "Moverse entre productos"], ["Enter", "Agregar el producto resaltado o el código escrito"],
  ["3*código", "Agregar 3 unidades (también 3*arroz)"], ["*6", "Dejar la línea activa en 6 unidades"],
  ["+  /  −", "Sumar o restar una unidad a la línea activa"], ["Re Pág / Av Pág", "Cambiar la línea activa del carrito"],
  ["Supr", "Quitar la línea activa"], ["F3", "Venta rápida por monto"], ["F4", "Elegir cliente"], ["F9", "Cobrar · dentro del cobro: confirmar"],
  ["↑ ↓ (en el cobro)", "Cambiar de método de pago"], ["Enter (campo vacío)", "Completar lo que falta con ese método"],
  ["Esc", "Cerrar ventana o limpiar búsqueda"], ["F1  o  ?", "Ver esta ayuda"],
];

function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-labelledby="kb-title" className="relative w-full max-w-lg rounded-[24px] bg-surface p-6 shadow-2xl">
        <button onClick={onClose} autoFocus className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        <h2 id="kb-title" className="mb-4 flex items-center gap-2 text-lg font-semibold"><Keyboard className="size-5" /> Atajos de teclado</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="contents"><dt><kbd className="kbd whitespace-nowrap">{k}</kbd></dt><dd className="text-ink-2">{d}</dd></div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-ink-2">La pistola lectora funciona siempre, aunque el cursor no esté en el buscador.</p>
      </div>
    </div>
  );
}
