"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Lock, ScanBarcode } from "lucide-react";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatMoney, toCents } from "@/domain/money";
import { cleanCode, marginPct, priceWarnings, sameCode, TAX_RATES, taxIncluded } from "@/domain/products";
import { IconPicker } from "./pickers";
import { toast } from "@/components/toast";
import { createProductAction, lookupCodeAction, removeProductImageAction, updateProductAction, uploadProductImageAction } from "./actions";
import Link from "next/link";
import { PhotoField } from "./photo-field";
import { MoneyInput as SharedMoneyInput } from "@/components/money-input";
import { CameraScanner } from "@/components/barcode";

export interface FormCategory { id: number; name: string; icon: string; color: string }
export interface FormProduct {
  id: number; code: string; name: string; categoryId: number; icon: string | null;
  price: number; cost: number; taxRate: number; minStock: number; active: boolean; stock: number;
  imageUrl: string | null;
}

/** Céntimos → texto editable en pesos ("6.500", "6.500,5"), que `toCents` vuelve a leer igual. */
const pesos = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const toInput = (c: number) => pesos.format(Math.round(c / 100));

export function ProductForm({ product, categories, canPrice, canAdjust }: {
  product?: FormProduct; categories: FormCategory[]; canPrice: boolean; canAdjust: boolean;
}) {
  const router = useRouter();
  const isNew = !product;
  const [code, setCode] = useState(product?.code ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState<number>(product?.categoryId ?? categories[0]?.id ?? 0);
  const [icon, setIcon] = useState<string | null>(product?.icon ?? null);
  const [price, setPrice] = useState(product ? toInput(product.price) : "");
  const [cost, setCost] = useState(product ? toInput(product.cost) : "");
  const [taxRate, setTaxRate] = useState(product?.taxRate ?? 0);
  const [minStock, setMinStock] = useState(String(product?.minStock ?? 5));
  const [initialStock, setInitialStock] = useState("0");
  const [active, setActive] = useState(product?.active ?? canPrice);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(product?.imageUrl ?? null);
  const [scanning, setScanning] = useState(false);
  const [dupe, setDupe] = useState<{ id: number; name: string } | null>(null);
  // Avisa en el momento si el código ya es de otro producto (al escanear o al salir del campo)
  const checkCode = async (c: string) => {
    if (!c.trim() || (product && sameCode(c, product.code))) return setDupe(null);
    const r = await lookupCodeAction(c);
    setDupe(r.ok && r.data && r.data.id !== product?.id ? r.data : null);
  };
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const cat = categories.find((c) => c.id === categoryId) ?? categories[0];
  const look = { name: icon ?? cat?.icon ?? "package", color: cat?.color ?? "gray" };
  const p = toCents(price);
  const c = toCents(cost === "" ? "0" : cost);
  const margin = p !== null && c !== null ? marginPct(p, c) : null;
  const warnings = p !== null && c !== null ? priceWarnings(p, c) : [];

  const submit = () => start(async () => {
    setMessage(null);
    const payload = {
      code, name, categoryId, icon, minStock: Number(minStock), active,
      ...(canPrice ? { price, cost, taxRate } : {}),
      ...(isNew && canAdjust ? { initialStock: Number(initialStock || 0) } : {}),
    };
    // Pasos visibles: guardar los datos y, si hay foto nueva, subirla
    const steps = photo ? 2 : 1;
    const step = (n: number, what: string) => (steps > 1 ? `Paso ${n} de ${steps} · ${what}` : undefined);
    const tid = toast.loading(isNew ? "Creando producto…" : "Guardando cambios…", { detail: step(1, "Guardando los datos") });
    try {
    const r = isNew ? await createProductAction(payload) : await updateProductAction(product.id, payload);
    if (!r.ok) {
      const fields = (r.data?.fields as Record<string, string>) ?? {};
      setErrors(fields);
      setMessage({ tone: "error", text: r.message });
      // Los errores por campo ya se ven en el formulario: el aviso solo resume
      toast.update(tid, { tone: "error", message: Object.keys(fields).length ? "Revisa los campos marcados" : r.message, detail: Object.keys(fields).length ? r.message : undefined });
      return;
    }
    setErrors({});
    const id = isNew ? r.data.id : product.id;
    if (photo) {
      toast.update(tid, { message: isNew ? "Creando producto…" : "Guardando cambios…", detail: step(2, "Subiendo la foto") });
      const fd = new FormData();
      fd.set("photo", photo, "foto.jpg");
      const up = await uploadProductImageAction(id, fd);
      if (!up.ok) {
        setMessage({ tone: "error", text: `Producto guardado, pero la foto no: ${up.message}` });
        toast.update(tid, { tone: "warn", message: "Producto guardado, pero la foto no", detail: up.message });
        if (isNew) router.push(`/productos/${id}`);
        return;
      }
      setImageUrl(up.data.imageUrl);
      setPhoto(null);
    }
    const unchanged = "changed" in r.data && !r.data.changed && !photo;
    // Cambio de precio: decirlo explícito (queda en el historial de precios)
    const newPrice = canPrice ? toCents(price) : null;
    const priceMsg = !isNew && newPrice !== null && newPrice !== product.price ? `Precio: ${formatMoney(product.price)} → ${formatMoney(newPrice)}` : undefined;
    if (unchanged) toast.update(tid, { tone: "info", message: "No había cambios por guardar" });
    else toast.update(tid, { tone: "success", message: isNew ? `Producto creado: ${name.trim()}` : "Cambios guardados", detail: priceMsg ?? (photo ? "Con foto nueva" : isNew ? "Ya aparece en Productos" : name.trim()) });
    if (isNew) router.push(`/productos/${id}`);
    else setMessage({ tone: "ok", text: unchanged ? "No había cambios por guardar." : priceMsg ? `Cambios guardados. ${priceMsg}.` : "Cambios guardados." });
    } catch (e) {
      toast.update(tid, { tone: "error", message: "No se pudo guardar", detail: "Revisa la conexión e intenta de nuevo." });
      throw e;
    }
  });

  const err = (k: string) => errors[k] && <p id={`err-${k}`} className="mt-1 text-xs text-danger">{errors[k]}</p>;
  const described = (k: string) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `err-${k}` } : {});

  return (
    <form action={submit} className="grid gap-5 pb-20 lg:grid-cols-[1fr_320px] lg:items-start lg:pb-0">
      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Datos del producto</h2>
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <div>
              <Label htmlFor="code">Código de barras</Label>
              <div className="relative">
                <Input
                  id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={60} autoComplete="off" autoFocus={isNew}
                  // El lector de barras termina con Enter: pasamos al nombre en lugar de enviar
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setCode(cleanCode(code)); checkCode(code); document.getElementById("name")?.focus(); } }}
                  onBlur={() => { setCode(cleanCode(code)); checkCode(code); }}
                  placeholder="Escanea o escribe" className="tabular pr-9" {...described("code")}
                />
                <button type="button" onClick={() => setScanning(true)} aria-label="Escanear con la cámara" title="Escanear con la cámara" className="absolute right-1 top-1/2 grid -translate-y-1/2 place-items-center rounded-lg p-1.5 text-accent hover:bg-accent-soft">
                  <ScanBarcode className="size-4" />
                </button>
                {scanning && <CameraScanner title="Código del producto" onClose={() => setScanning(false)} onDetected={(c) => { setScanning(false); setCode(cleanCode(c)); checkCode(c); document.getElementById("name")?.focus(); }} />}
              </div>
              {err("code")}
              {dupe && (
                <p role="alert" className="mt-1 text-xs text-warn">
                  Este código ya es de <b>{dupe.name}</b>. <Link href={`/productos/${dupe.id}`} className="font-medium text-accent underline-offset-2 hover:underline">Abrir ese producto</Link>
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="name">Nombre</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Ej. Panela La Pradera 500 g" {...described("name")} />
              {err("name")}
            </div>
          </div>
          <div>
            <span id="cat-label" className="mb-1.5 block text-[13px] font-medium text-ink-2">Categoría</span>
            <div role="radiogroup" aria-labelledby="cat-label" className="flex flex-wrap gap-2">
              {categories.map((k) => (
                <button
                  key={k.id} type="button" role="radio" aria-checked={k.id === categoryId} onClick={() => setCategoryId(k.id)}
                  className={clsx("flex h-9 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[13px] font-medium transition",
                    k.id === categoryId ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink-3")}
                >
                  <IconTile name={k.icon} color={k.color} size="sm" solid={k.id === categoryId} className="!size-6 !rounded-full" /> {k.name}
                </button>
              ))}
            </div>
            {err("categoryId")}
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Foto de referencia</span>
            <PhotoField
              current={imageUrl} pending={photo} onPick={setPhoto} look={look}
              onRemove={product ? () => start(async () => { const r = await toast.promise(removeProductImageAction(product.id), { loading: "Quitando la foto…", success: "Foto quitada" }); if (r.ok) setImageUrl(null); }) : undefined}
            />
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Ícono <span className="font-normal text-ink-3">· toma el color de la categoría</span></span>
            <IconPicker value={icon} onChange={setIcon} color={look.color} inherit={cat ? { icon: cat.icon, label: `Usar el de ${cat.name}` } : undefined} label="Ícono del producto" />
            {err("icon")}
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Precio</h2>
            {!canPrice && <Badge><Lock className="size-3" /> Solo el administrador cambia precios</Badge>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="price">Precio de venta (IVA incluido)</Label>
              <MoneyInput id="price" value={price} onChange={setPrice} readOnly={!canPrice} required={canPrice} {...described("price")} />
              {err("price")}
            </div>
            <div>
              <Label htmlFor="cost">Costo</Label>
              <MoneyInput id="cost" value={cost} onChange={setCost} readOnly={!canPrice} {...described("cost")} />
              {err("cost")}
            </div>
          </div>
          <div>
            <span id="tax-label" className="mb-1.5 block text-[13px] font-medium text-ink-2">IVA</span>
            <div role="radiogroup" aria-labelledby="tax-label" className="inline-grid grid-cols-3 rounded-xl bg-black/[0.05] p-1 text-sm">
              {TAX_RATES.map((t) => (
                <button
                  key={t} type="button" role="radio" aria-checked={taxRate === t} disabled={!canPrice} onClick={() => setTaxRate(t)}
                  className={clsx("tabular h-8 min-w-16 rounded-[9px] px-3 font-medium transition disabled:cursor-not-allowed", taxRate === t ? "bg-surface shadow-sm" : "text-ink-2", !canPrice && taxRate !== t && "opacity-50")}
                >
                  {t} %
                </button>
              ))}
            </div>
            {err("taxRate")}
          </div>
          <p className="tabular text-sm text-ink-2 lg:hidden" aria-hidden>
            Margen <b className={clsx(margin !== null && margin < 0 ? "text-danger" : "text-ink")}>{margin === null ? "—" : `${margin.toLocaleString("es-CO")} %`}</b>
            {warnings.length > 0 && <span className="text-warn"> · por debajo del costo</span>}
          </p>
          {isNew && !canPrice && (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">El producto se crea <b>inactivo</b> y sin precio; un administrador le pone el precio y lo activa.</p>
          )}
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Inventario</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="minStock">Stock mínimo (alerta)</Label>
              <Input id="minStock" type="number" inputMode="numeric" min={0} step={1} value={minStock} onChange={(e) => setMinStock(e.target.value)} required className="tabular" {...described("minStock")} />
              {err("minStock")}
            </div>
            {isNew ? (
              canAdjust && (
                <div>
                  <Label htmlFor="initialStock">Stock inicial</Label>
                  <Input id="initialStock" type="number" inputMode="numeric" min={0} step={1} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className="tabular" {...described("initialStock")} />
                  {err("initialStock") || <p className="mt-1 text-xs text-ink-3">Entra al kardex como movimiento “Inicial”.</p>}
                </div>
              )
            ) : (
              <div>
                <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Stock actual</span>
                <div className="tabular flex h-10 items-center text-lg font-semibold">{product.stock}</div>
                <p className="text-xs text-ink-3">Cambia solo con ventas, compras o ajustes.</p>
              </div>
            )}
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-surface-2 px-4 py-3">
            <span>
              <span className="block text-sm font-medium">Activo</span>
              <span className="block text-xs text-ink-2">Si lo desactivas deja de aparecer en Vender. Nunca se borra.</span>
            </span>
            <input type="checkbox" role="switch" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Producto activo" className="peer sr-only" />
            <span aria-hidden className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-black/10 transition peer-checked:bg-ok peer-focus-visible:ring-4 peer-focus-visible:ring-accent-soft after:absolute after:left-[2px] after:top-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
          </label>
          {err("active")}
        </Card>
      </div>

      {/* Vista previa y margen: columna fija en escritorio */}
      <div className="space-y-4 lg:sticky lg:top-6">
        <Card className="p-5">
          <div className="mb-3 text-xs font-medium text-ink-2">Así se verá en Vender</div>
          <div className={clsx("rounded-2xl border border-line bg-surface p-3.5 shadow-card", !active && "opacity-50")}>
            {photo || imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa
              <img src={photoUrl ?? imageUrl!} alt="" className="mb-3 aspect-[4/3] w-full rounded-xl bg-white object-contain" />
            ) : <IconTile {...look} size="lg" className="mb-3" />}
            <div className="line-clamp-2 min-h-10 text-[14px] font-medium leading-5">{name || "Nombre del producto"}</div>
            <div className="tabular mt-2 text-[15px] font-semibold">{p !== null ? formatMoney(p) : "—"}</div>
          </div>
          {!active && <p className="mt-2 text-xs text-ink-2">Inactivo: no aparece en Vender.</p>}
        </Card>
        <Card className="space-y-2 p-5 text-sm" aria-live="polite">
          <div className="flex items-baseline justify-between">
            <span className="text-ink-2">Margen</span>
            <span className={clsx("tabular text-2xl font-semibold tracking-tight", margin === null ? "text-ink-3" : margin < 0 ? "text-danger" : margin < 10 ? "text-warn" : "text-ok")}>
              {margin === null ? "—" : `${margin.toLocaleString("es-CO")} %`}
            </span>
          </div>
          <Row label="Ganancia por unidad" value={p !== null && c !== null ? formatMoney(p - c) : "—"} />
          <Row label={`IVA contenido (${taxRate} %)`} value={p !== null ? formatMoney(taxIncluded(p, taxRate)) : "—"} />
          <Row label="Precio sin IVA" value={p !== null ? formatMoney(p - taxIncluded(p, taxRate)) : "—"} />
          {warnings.map((w) => <p key={w} className="flex gap-2 rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn"><AlertTriangle className="size-4 shrink-0" />{w}</p>)}
        </Card>
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={clsx("flex items-center gap-2 rounded-xl px-3 py-2 text-sm", message.tone === "error" ? "bg-danger/10 text-danger" : "bg-ok/10 text-[#248a3d]")}>
            {message.tone === "ok" ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}{message.text}
          </p>
        )}
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-glass p-3 backdrop-blur-xl md:bottom-0 md:left-[var(--sb-w)] lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          <Button size="lg" className="w-full" pending={pending} pendingText={isNew ? "Creando…" : "Guardando…"}>{isNew ? "Crear producto" : "Guardar cambios"}</Button>
        </div>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><span className="text-ink-2">{label}</span><span className="tabular">{value}</span></div>;
}

function MoneyInput({ value, onChange, readOnly, ...p }: { id: string; value: string; onChange: (v: string) => void; readOnly?: boolean; required?: boolean }) {
  return (
    <SharedMoneyInput
      {...p} value={value} onValue={onChange} readOnly={readOnly} aria-readonly={readOnly} placeholder="0"
      className={clsx("text-base font-medium", readOnly && "cursor-not-allowed bg-black/[0.03] text-ink-2 focus:ring-0")}
    />
  );
}
