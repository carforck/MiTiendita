"use client";
/**
 * Factura (ticket 80 mm): vista en pantalla/impresión, imagen PNG (la misma que se imprime) y envío por WhatsApp.
 * Con la API de WhatsApp Business configurada (server/whatsapp.ts) la imagen llega sola al cliente;
 * sin ella se comparte o se copia la imagen para enviarla desde la app de WhatsApp.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Download, Image as ImageIcon, MessageCircle, Pencil, Printer, Share2, X } from "lucide-react";
import { uuid } from "@/lib/uuid";
import { Button, Input } from "@/components/ui";
import { toast } from "@/components/toast";
import { formatMoney } from "@/domain/money";
import { normalizePhone } from "@/domain/customers";
import { STORE_NAME, VENDOR, formatPhone, waNumber } from "@/lib/brand";
import { sendInvoiceWhatsAppAction, shareInvoiceAction } from "@/app/(app)/ventas/whatsapp-actions";
import { saveCustomerPhoneAction } from "@/app/(app)/clientes/actions";

export type ReceiptData = {
  saleId: number;
  at: Date;
  cashier: string;
  customer: string;
  lines: { name: string; quantity: number; price: number; amount?: number }[];
  total: number;
  payments: { name: string; amount: number }[];
  change: number;
};
export type ReceiptCustomer = { id: number; name: string; phone: string | null } | null;

/* ───────────────────────── Ticket (HTML, se imprime con #ticket) ───────────────────────── */

export function Ticket({ r }: { r: ReceiptData }) {
  return (
    <div id="ticket" className="tabular mx-auto w-full max-w-[300px] rounded-xl border border-dashed border-line p-4 font-mono text-[12px] leading-5">
      <div className="text-center font-semibold">{STORE_NAME}</div>
      <div className="text-center">Factura de venta #{r.saleId}</div>
      <div className="text-center">{r.at.toLocaleString("es-CO")}</div>
      <div className="text-center">Atendió: {r.cashier} · {r.customer}</div>
      <hr className="my-2 border-dashed border-line" />
      {r.lines.map((l, i) => (
        <div key={i} className="flex justify-between gap-2"><span className="truncate">{l.quantity} × {l.name}</span><span>{formatMoney(l.amount ?? l.quantity * l.price)}</span></div>
      ))}
      <hr className="my-2 border-dashed border-line" />
      <div className="flex justify-between font-semibold"><span>TOTAL</span><span>{formatMoney(r.total)}</span></div>
      {r.payments.map((p, i) => <div key={i} className="flex justify-between"><span>{p.name}</span><span>{formatMoney(p.amount)}</span></div>)}
      {r.change > 0 && <div className="flex justify-between"><span>Vuelto</span><span>{formatMoney(r.change)}</span></div>}
      <div className="mt-2 text-center">¡Gracias por su compra!</div>
      <hr className="my-2 border-dashed border-line" />
      <div className="text-center text-[10px] leading-4 text-ink-2">
        Software desarrollado por <span className="font-semibold">{VENDOR.name}</span><br />
        ¿Quieres este sistema para tu negocio?<br />
        {VENDOR.phone ? <>Contacto: {formatPhone(VENDOR.phone)} · </> : null}{VENDOR.site}
      </div>
    </div>
  );
}

/* ───────────────────────── Imagen PNG (canvas) ───────────────────────── */

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

/**
 * Dibuja el ticket en un canvas, calcado del <Ticket> en pantalla (mismas medidas en px CSS: 300 de ancho,
 * texto de 12 px con interlínea 20, recuadro punteado) y lo devuelve como PNG a 3× para que se lea nítido.
 */
export function ticketPng(r: ReceiptData): Promise<Blob> {
  const TW = 300, M = 14, P = 16, S = 3, FS = 12, LH = 20; // ancho del ticket, margen exterior, relleno, escala, letra, interlínea
  const IW = TW - 2 * P; // ancho útil del texto
  const INK = "#1d1d1f", INK2 = "#6e6e73";
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const font = (size: number, weight = 400) => `${weight} ${size}px ${MONO}`;
  const fit = (t: string, max: number) => {
    if (ctx.measureText(t).width <= max) return t;
    while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  };
  /** Parte un texto en renglones que caben en `max` (como el text-center que envuelve en pantalla). */
  const wrap = (t: string, max: number) => {
    const out: string[] = []; let line = "";
    for (const w of t.split(" ")) {
      const next = line ? `${line} ${w}` : w;
      if (line && ctx.measureText(next).width > max) { out.push(line); line = w; } else line = next;
    }
    if (line) out.push(line);
    return out;
  };

  type Op = { h: number; draw: (y: number) => void };
  const ops: Op[] = [];
  const x0 = M + P, x1 = M + TW - P, cx = M + TW / 2;
  const center = (t: string, o: { weight?: number; size?: number; color?: string; lh?: number } = {}) => {
    const size = o.size ?? FS, lh = o.lh ?? LH;
    ctx.font = font(size, o.weight);
    for (const l of wrap(t, IW)) {
      ops.push({ h: lh, draw: (y) => { ctx.font = font(size, o.weight); ctx.fillStyle = o.color ?? INK; ctx.textAlign = "center"; ctx.fillText(l, cx, y + lh / 2); } });
    }
  };
  const row = (left: string, right: string, weight = 400) =>
    ops.push({ h: LH, draw: (y) => {
      ctx.font = font(FS, weight); ctx.fillStyle = INK;
      const rw = ctx.measureText(right).width;
      ctx.textAlign = "left"; ctx.fillText(fit(left, IW - rw - 8), x0, y + LH / 2);
      ctx.textAlign = "right"; ctx.fillText(right, x1, y + LH / 2);
    } });
  const hr = () => ops.push({ h: 17, draw: (y) => {
    ctx.strokeStyle = "#dcdce0"; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x0, y + 8.5); ctx.lineTo(x1, y + 8.5); ctx.stroke(); ctx.setLineDash([]);
  } });
  const gap = (h: number) => ops.push({ h, draw: () => {} });

  center(STORE_NAME, { weight: 700 });
  center(`Factura de venta #${r.saleId}`);
  center(r.at.toLocaleString("es-CO"));
  center(`Atendió: ${r.cashier} · ${r.customer}`);
  hr();
  for (const l of r.lines) row(`${l.quantity} × ${l.name}`, formatMoney(l.amount ?? l.quantity * l.price));
  hr();
  row("TOTAL", formatMoney(r.total), 700);
  for (const p of r.payments) row(p.name, formatMoney(p.amount));
  if (r.change > 0) row("Vuelto", formatMoney(r.change));
  gap(8);
  center("¡Gracias por su compra!");
  hr();
  // Pie: "Software desarrollado por" normal + nombre en negrita, centrados juntos
  ops.push({ h: 16, draw: (y) => {
    const a = "Software desarrollado por ", b = VENDOR.name;
    ctx.font = font(10); const wa = ctx.measureText(a).width;
    ctx.font = font(10, 700); const wb = ctx.measureText(b).width;
    const start = cx - (wa + wb) / 2;
    ctx.fillStyle = INK2; ctx.textAlign = "left";
    ctx.font = font(10); ctx.fillText(a, start, y + 8);
    ctx.font = font(10, 700); ctx.fillText(b, start + wa, y + 8);
  } });
  center("¿Quieres este sistema para tu negocio?", { size: 10, color: INK2, lh: 16 });
  center(VENDOR.phone ? `Contacto: ${formatPhone(VENDOR.phone)} · ${VENDOR.site}` : VENDOR.site, { size: 10, color: INK2, lh: 16 });

  const content = ops.reduce((s, o) => s + o.h, 0);
  const BH = content + 2 * P, W = TW + 2 * M, H = BH + 2 * M;
  c.width = W * S; c.height = H * S;
  ctx.scale(S, S);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  // Recuadro punteado redondeado, como en pantalla
  ctx.strokeStyle = "#dcdce0"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.roundRect(M + 0.5, M + 0.5, TW - 1, BH - 1, 12); ctx.stroke(); ctx.setLineDash([]);
  let y = M + P;
  for (const o of ops) { ctx.textBaseline = "middle"; o.draw(y); y += o.h; }
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("No se pudo generar la imagen"))), "image/png"));
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ───────────────────────── Envío por WhatsApp ───────────────────────── */

/** Celular válido para WhatsApp: 10 dígitos que empiezan por 3 (Colombia) o un número internacional. */
function phoneError(raw: string): string | null {
  const p = normalizePhone(raw) ?? "";
  if (!p) return "Escribe el número de WhatsApp del cliente.";
  if (p.length === 10 && p.startsWith("3")) return null;
  if (p.length >= 11 && p.length <= 15) return null;
  return "Revisa el número: un celular tiene 10 dígitos y empieza por 3 (ej. 300 123 4567).";
}

type Status = { tone: "ok" | "warn" | "info"; text: string };

/**
 * `direct`: la API de WhatsApp está configurada en el servidor → la factura se envía sola, como imagen.
 *
 * Sin API (gratis): un solo botón abre el chat del cliente con un mensaje listo que trae el enlace de la factura
 * (/f/<token>); WhatsApp lo muestra con la imagen de la factura como vista previa, solo hay que tocar Enviar.
 * El mismo toque deja la imagen copiada por si se quiere adjuntar también completa (pegar).
 * Ninguna web puede abrir un chat con un archivo ya adjunto: wa.me solo acepta número y texto, y
 * "Compartir" adjunta el archivo pero no deja elegir el destino. Por eso la imagen viaja como enlace.
 */
export function WhatsAppSend({ r, customer, direct }: { r: ReceiptData; customer: ReceiptCustomer; direct: boolean }) {
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [name, setName] = useState(customer?.name ?? "");
  const [editing, setEditing] = useState(!customer?.phone);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [sending, setSending] = useState(false);
  const [saving, startSave] = useTransition();
  const [open, setOpen] = useState(false);
  const blob = useRef<Blob | null>(null);
  const [token] = useState(uuid);
  const [share, setShare] = useState<"idle" | "pending" | "ready" | "error">("idle");
  const isNew = !customer; // consumidor final: hay que pedir el nombre para registrarlo

  // La imagen se prepara de una vez: al tocar "Enviar" debe estar lista (portapapeles y compartir exigen el gesto)
  useEffect(() => { ticketPng(r).then((b) => { blob.current = b; }, () => {}); }, [r]);

  // Al abrir el panel se sube la imagen (una sola vez) para que el enlace de la factura ya funcione al enviar
  const started = useRef(false);
  useEffect(() => {
    if (!open || direct || started.current) return;
    started.current = true;
    queueMicrotask(() => setShare("pending"));
    (async () => {
      const fd = new FormData();
      fd.set("token", token); fd.set("saleId", String(r.saleId));
      fd.set("image", blob.current ?? (blob.current = await ticketPng(r)), `factura-${r.saleId}.png`);
      const res = await shareInvoiceAction(fd);
      setShare(res.ok ? "ready" : "error");
    })().catch(() => setShare("error"));
  }, [open, direct, token, r]);

  const digits = normalizePhone(phone) ?? "";
  const who = (name || customer?.name || "el cliente").trim();
  const link = typeof window !== "undefined" ? `${location.origin}/f/${token}` : "";
  const first = who.split(" ")[0];
  const message = `Hola${first && first !== "el" && first !== "Consumidor" ? ` ${first}` : ""}, gracias por tu compra en ${STORE_NAME}. Aquí está tu factura #${r.saleId} por ${formatMoney(r.total)}:`;
  const chatUrl = `https://wa.me/${waNumber(digits)}?text=${encodeURIComponent(share === "error" ? message.replace(/:$/, ".") : `${message}\n${link}`)}`;
  const file = () => new File([blob.current!], `factura-${r.saleId}.png`, { type: "image/png" });
  // Copiar o compartir una imagen solo funciona en HTTPS o localhost; por http://IP el navegador lo bloquea
  const insecure = typeof window !== "undefined" && !window.isSecureContext;
  const httpsUrl = typeof window !== "undefined" ? `https://${location.hostname}:3443${location.pathname}` : "";
  const canShare = useMemo(() => typeof navigator !== "undefined" && !!navigator.canShare && typeof File !== "undefined"
    && window.matchMedia("(pointer: coarse)").matches
    && navigator.canShare({ files: [new File([""], "f.png", { type: "image/png" })] }), []);

  function validate(): boolean {
    const err = phoneError(phone) ?? (isNew && remember && name.trim().length < 2 ? "Escribe el nombre del cliente para registrarlo." : null);
    setError(err);
    return !err;
  }

  /** Guarda el número para la próxima compra, sin frenar el envío. */
  function rememberPhone() {
    if (!remember || digits === (normalizePhone(customer?.phone) ?? "")) return;
    startSave(async () => {
      const res = await saveCustomerPhoneAction({ customerId: customer?.id ?? null, name: name.trim(), phone: digits });
      if (!res.ok) {
        const f = res.data?.fields as Record<string, string> | undefined;
        setError(`No se guardó el número: ${f?.phone ?? f?.name ?? res.message}`);
      } else {
        setStatus((s) => s && { ...s, text: `${s.text} ${res.data.created ? `Registramos a ${res.data.name}` : "Guardamos el número"} para la próxima compra.` });
        toast.success(res.data.created ? `Cliente ${res.data.name} registrado` : "Número de WhatsApp guardado", { detail: `${formatPhone(digits)} · para la próxima compra` });
      }
    });
  }

  /* Envío directo por la API: la imagen llega sola al chat del cliente */
  async function sendDirect() {
    if (!validate()) return;
    setSending(true); setStatus(null);
    const id = toast.loading("Enviando factura por WhatsApp…", { detail: "Paso 1 de 2 · Preparando la imagen" });
    try {
      const img = blob.current ?? (blob.current = await ticketPng(r));
      const fd = new FormData();
      fd.set("saleId", String(r.saleId)); fd.set("phone", digits); fd.set("name", who);
      fd.set("image", img, `factura-${r.saleId}.png`);
      toast.update(id, { message: "Enviando factura por WhatsApp…", detail: `Paso 2 de 2 · Enviando a ${who}` });
      const res = await sendInvoiceWhatsAppAction(fd);
      // El error se explica dentro del panel, junto al número
      if (!res.ok) { toast.dismiss(id); setError(res.message); return; }
      toast.update(id, { tone: "success", message: `Factura #${r.saleId} enviada por WhatsApp`, detail: `${who} · ${formatPhone(digits)}` });
      setStatus({ tone: "ok", text: `✓ Factura enviada como imagen al WhatsApp de ${who} (${formatPhone(digits)}).` });
      setEditing(false);
      rememberPhone();
    } catch {
      toast.dismiss(id);
      setError("No se pudo enviar. Revisa la conexión e intenta de nuevo.");
    } finally {
      setSending(false);
    }
  }

  /* Solo la imagen, desde la hoja de compartir del celular (hay que elegir el chat en WhatsApp) */
  async function shareImage() {
    if (!blob.current) return;
    try { await navigator.share({ files: [file()] }); } catch { /* cancelado */ }
  }

  /** Volver a copiar la imagen (si al cambiar a WhatsApp se perdió el portapapeles). */
  function copyAgain() {
    const img = blob.current;
    if (!img || !navigator.clipboard?.write) return;
    navigator.clipboard.write([new ClipboardItem({ "image/png": img })]).then(
      () => setStatus({ tone: "ok", text: "Imagen copiada de nuevo. En el chat de WhatsApp pega con Ctrl+V (⌘V en Mac) y envía." }),
      () => setStatus({ tone: "warn", text: "El navegador no dejó copiar la imagen. Usa «Descargar imagen» y adjúntala con el clip 📎." }),
    );
  }

  /* Botón único (sin API): abre el chat del cliente con el mensaje y el enlace de la factura, y copia la imagen.
     Debe correr dentro del toque: el portapapeles lo exige. */
  function sendToChat(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!validate()) { e.preventDefault(); return; }
    const img = blob.current;
    let copied: Promise<boolean> = Promise.resolve(false);
    if (img && window.isSecureContext && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      copied = navigator.clipboard.write([new ClipboardItem({ "image/png": img })]).then(() => true, () => false);
    }
    copied.then((ok) => {
      const paste = ok ? " Si además quieres adjuntar la imagen completa: mantén presionado el cuadro de mensaje → Pegar (en computador Ctrl+V / ⌘V)." : "";
      setStatus(share === "error"
        ? { tone: "warn", text: `Se abrió el chat de ${who}, pero no se pudo crear el enlace de la factura.${ok ? " La imagen quedó copiada: pégala en el chat y envía." : " Usa «Descargar imagen» y adjúntala con el clip 📎."}` }
        : { tone: "ok", text: `Se abrió el chat de ${who} con el mensaje y el enlace de la factura (se ve con la imagen). Solo toca Enviar.${paste}` });
    });
    rememberPhone();
    setEditing(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 text-sm font-medium text-white transition hover:brightness-105 active:scale-[0.98]">
        <MessageCircle className="size-4" /> WhatsApp
      </button>
    );
  }

  const primary = "flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25d366] text-[15px] font-semibold text-white transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60";
  const target = digits ? formatPhone(digits) : "";
  return (
    <div className="col-span-full rounded-2xl border border-[#25d366]/40 bg-[#25d366]/[0.06] p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold"><MessageCircle className="size-4 text-[#1da851]" /> Enviar factura por WhatsApp</div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 text-ink-2 hover:bg-black/5" aria-label="Cerrar envío por WhatsApp"><X className="size-4" /></button>
      </div>

      {!editing && digits ? (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
          <div className="min-w-0"><div className="truncate font-medium">{name || customer?.name}</div><div className="tabular text-ink-2">{target}</div></div>
          <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1 text-[13px] text-accent"><Pencil className="size-3.5" /> Cambiar</button>
        </div>
      ) : (
        <div className="mb-3 space-y-2">
          <p className="text-[13px] text-ink-2">
            {customer?.phone ? "Escribe el nuevo número." : isNew ? "Este cliente no está registrado. Escribe su nombre y WhatsApp para enviarle la factura y tenerlo para la próxima." : `${customer.name} no tiene WhatsApp registrado. Escríbelo para enviarle la factura.`}
          </p>
          {isNew && <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del cliente" aria-label="Nombre del cliente" autoComplete="off" />}
          <Input value={phone} onChange={(e) => { setPhone(e.target.value); setError(null); }} placeholder="Celular · 300 123 4567" aria-label="WhatsApp del cliente" inputMode="tel" autoComplete="off" autoFocus />
          <label className="flex items-center gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[#25d366]" />
            {isNew ? "Registrar cliente para próximas compras" : "Guardar este número en el cliente"}
          </label>
        </div>
      )}

      {error && <p role="alert" className="mb-2 text-[13px] text-danger">{error}</p>}

      {direct ? (
        <button type="button" onClick={sendDirect} disabled={sending} className={primary}>
          <ImageIcon className="size-5" /> {sending ? "Enviando imagen…" : target ? `Enviar imagen a ${target}` : "Enviar imagen de la factura"}
        </button>
      ) : (
        <a href={digits ? chatUrl : undefined} target="_blank" rel="noopener noreferrer" onClick={sendToChat} aria-disabled={share === "pending" || undefined} className={clsx(primary, share === "pending" && "pointer-events-none opacity-60")}>
          <MessageCircle className="size-5" /> {share === "pending" ? "Preparando factura…" : target ? `Enviar factura a ${target}` : "Enviar factura"}
        </a>
      )}

      <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12px]">
        {!direct && canShare && <button type="button" onClick={shareImage} className="flex items-center gap-1 text-ink-2 hover:text-ink"><Share2 className="size-3.5" /> Solo compartir la imagen</button>}
        {!direct && !insecure && status && <button type="button" onClick={copyAgain} className="flex items-center gap-1 text-ink-2 hover:text-ink"><ImageIcon className="size-3.5" /> Copiar imagen otra vez</button>}
        <button type="button" onClick={() => blob.current && download(blob.current, `factura-${r.saleId}.png`)} className="flex items-center gap-1 text-ink-2 hover:text-ink"><Download className="size-3.5" /> Descargar imagen</button>
      </div>
      {saving && <p className="mt-2 text-center text-[12px] text-ink-2">Guardando el número…</p>}
      {status && <p role="status" className={clsx("mt-2 rounded-lg px-2.5 py-2 text-[12px] leading-snug", status.tone === "ok" ? "bg-ok/12 text-[#1f7a35]" : status.tone === "warn" ? "bg-warn/12 text-[#a35a00]" : "bg-accent-soft text-[#0a5bc4]")}>{status.text}</p>}
      {!direct && insecure && <p className="mt-2 text-center text-[11px] leading-snug text-ink-3">Sin HTTPS el navegador no deja copiar la imagen; el enlace de la factura sí se envía. <a href={httpsUrl} className="underline">Abrir versión segura</a></p>}
    </div>
  );
}

/* ───────────────────────── Diálogo de factura ───────────────────────── */

export function ReceiptDialog({ r, customer, waDirect, onClose, closeLabel = "Nueva venta", title = "Venta registrada" }: {
  r: ReceiptData; customer: ReceiptCustomer; waDirect: boolean; onClose: () => void; closeLabel?: string; title?: string;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="no-print absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-label="Factura" className="relative max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-[24px] bg-surface p-6 shadow-2xl print:shadow-none">
        <div className="no-print mb-4 flex flex-col items-center text-center">
          <div className="mb-2 grid size-12 place-items-center rounded-full bg-ok text-white"><Check className="size-6" strokeWidth={3} /></div>
          <div className="text-lg font-semibold">{title}</div>
          {r.change > 0 && <div className="tabular mt-1 text-2xl font-semibold text-ok">Vuelto {formatMoney(r.change)}</div>}
        </div>
        <Ticket r={r} />
        <div className="no-print mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Button>
          <WhatsAppSend r={r} customer={customer} direct={waDirect} />
          <Button onClick={onClose} autoFocus className="col-span-full">{closeLabel}</Button>
        </div>
      </div>
    </div>
  );
}
