"use client";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { AtSign, HandCoins, IdCard, Phone, UserRound, X } from "lucide-react";
import { Button, Input, Label } from "@/components/ui";
import { MoneyInput } from "@/components/money-input";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { validateCreditLimit } from "@/domain/credit";
import { toast } from "@/components/toast";
import { nitCheckDigit, normalizeDocId, validateCustomer, type CustomerErrors, type CustomerField } from "@/domain/customers";
import { createCustomerAction, updateCustomerAction } from "./actions";

export type CustomerRef = { id: number; name: string; docId: string | null };
export type CustomerFormValue = {
  id: number; name: string; docId: string | null; phone: string | null; email: string | null;
  credit?: { enabled: boolean; limit: number; balance: number };
};

/**
 * Hoja para crear o editar un cliente: sube desde abajo en móvil y es un diálogo centrado en escritorio.
 * Valida en el navegador con las mismas reglas del servidor (`@/domain/customers`) y muestra por campo
 * los errores que devuelva el servidor (p. ej. documento duplicado).
 */
export function CustomerSheet({ customer, compact = false, canManageCredit = false, onClose, onSaved }: {
  customer?: CustomerFormValue;
  compact?: boolean;
  /** Solo el admin (`credit.manage`) ve y cambia "Puede fiar" y el cupo. */
  canManageCredit?: boolean;
  onClose: () => void;
  onSaved: (c: CustomerRef) => void;
}) {
  const uid = useId();
  const [v, setV] = useState({ name: customer?.name ?? "", docId: customer?.docId ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "" });
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [creditOn, setCreditOn] = useState(customer?.credit?.enabled ?? false);
  const [limit, setLimit] = useState(customer?.credit?.limit ? formatTyping(String(Math.round(customer.credit.limit / 100)), 0) : "");
  const [limitError, setLimitError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const editing = !!customer;

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const set = (k: CustomerField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setV((o) => ({ ...o, [k]: e.target.value }));
    if (errors[k]) setErrors((o) => ({ ...o, [k]: undefined }));
  };

  const submit = () => {
    setFormError(null);
    const check = validateCustomer(v, { currentDocId: customer?.docId ?? null });
    if (!check.ok) { setErrors(check.errors); return; }
    let credit: { enabled: boolean; limit: number } | null = null;
    if (canManageCredit) {
      const cents = limit.trim() === "" ? 0 : toCents(limit);
      const e = cents === null ? "El cupo no es válido." : validateCreditLimit(creditOn, cents);
      if (e) { setLimitError(e); return; }
      credit = { enabled: creditOn, limit: cents ?? 0 };
    }
    start(async () => {
      // Los errores se muestran en el formulario (por campo); el aviso cuenta el avance y el resultado
      const r = await toast.promise(editing ? updateCustomerAction(customer.id, v, credit) : createCustomerAction(v, credit), {
        loading: editing ? "Guardando cliente…" : "Creando cliente…",
        success: (d) => ({ message: editing ? "Cliente actualizado" : `Cliente creado: ${d.name}`, detail: !editing && compact ? "Quedó elegido en esta venta" : undefined }),
        error: () => null,
      });
      if (r.ok) { onSaved({ id: r.data.id, name: r.data.name, docId: r.data.docId }); return; }
      const fields = (r.data?.fields ?? null) as (CustomerErrors & { creditLimit?: string }) | null;
      if (fields) setErrors(fields);
      if (fields?.creditLimit) setLimitError(fields.creditLimit);
      setFormError(r.message);
    });
  };

  // Ayuda: NIT de empresa (9 dígitos, empieza por 8 o 9) sin dígito de verificación
  const doc = normalizeDocId(v.docId);
  const nitHint = doc && /^[89]\d{8}$/.test(doc) && !errors.docId ? `Si es NIT, el dígito de verificación es ${nitCheckDigit(doc)} (${doc}-${nitCheckDigit(doc)}).` : null;

  const titleId = `${uid}-title`;
  const balance = customer?.credit?.balance ?? 0;
  // En <body>: un ancestro con backdrop-blur anclaría el "fixed" a él (igual que Sheet)
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center text-left sm:items-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <form
        role="dialog" aria-modal aria-labelledby={titleId} noValidate
        className={clsx("relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]", compact ? "max-w-sm p-5" : "max-w-md p-6")}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        <div className="mx-auto -mt-2 mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden />
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2 hover:text-ink" aria-label="Cerrar"><X className="size-4" /></button>
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">{editing ? "Editar cliente" : "Nuevo cliente"}</h2>
        {!compact && <p className="mt-0.5 text-sm text-ink-2">{editing ? "Las ventas anteriores conservan el nombre con el que se hicieron." : "Solo el nombre es obligatorio."}</p>}

        <div className={clsx("mt-4", compact ? "space-y-3" : "space-y-4")}>
          <Field id={`${uid}-name`} label="Nombre" icon={<UserRound className="size-4" />} error={errors.name}>
            <Input ref={nameRef} id={`${uid}-name`} name="name" value={v.name} onChange={set("name")} required maxLength={120} autoComplete="off"
              placeholder="Ej. Luz Dary Gómez" aria-invalid={!!errors.name} aria-describedby={errors.name ? `${uid}-name-err` : undefined} className="pl-9" />
          </Field>
          <Field id={`${uid}-doc`} label="Documento (CC o NIT)" optional icon={<IdCard className="size-4" />} error={errors.docId} hint={nitHint}>
            <Input id={`${uid}-doc`} name="docId" value={v.docId} onChange={set("docId")} maxLength={20} autoComplete="off" inputMode="text"
              placeholder="Ej. 43567890 o 900123456-8" aria-invalid={!!errors.docId} aria-describedby={errors.docId ? `${uid}-doc-err` : nitHint ? `${uid}-doc-hint` : undefined} className="tabular pl-9" />
          </Field>
          <div className={clsx("grid gap-3", !compact && "sm:grid-cols-2 sm:gap-4")}>
            <Field id={`${uid}-phone`} label="Celular" optional icon={<Phone className="size-4" />} error={errors.phone}>
              <Input id={`${uid}-phone`} name="phone" type="tel" value={v.phone} onChange={set("phone")} maxLength={20} autoComplete="off"
                placeholder="300 123 4567" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? `${uid}-phone-err` : undefined} className="tabular pl-9" />
            </Field>
            <Field id={`${uid}-email`} label="Correo" optional icon={<AtSign className="size-4" />} error={errors.email}>
              <Input id={`${uid}-email`} name="email" type="email" value={v.email} onChange={set("email")} maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false}
                placeholder="nombre@correo.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? `${uid}-email-err` : undefined} className="pl-9" />
            </Field>
          </div>
        </div>

        {canManageCredit && (
          <fieldset className="mt-4 rounded-2xl border border-line p-3.5">
            <legend className="flex items-center gap-1.5 px-1 text-[13px] font-medium text-ink-2"><HandCoins className="size-4" aria-hidden /> Fiado</legend>
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Puede fiar</span>
                <span className="block text-xs text-ink-2">{balance > 0 ? `Hoy debe ${formatMoney(balance)}.` : "Solo a clientes de confianza."}</span>
              </span>
              <input type="checkbox" role="switch" checked={creditOn} onChange={(e) => { setCreditOn(e.target.checked); setLimitError(null); }} aria-label="Puede fiar" className="peer sr-only" />
              <span aria-hidden className="relative h-[31px] w-[51px] shrink-0 rounded-full bg-black/10 transition peer-checked:bg-ok peer-focus-visible:ring-4 peer-focus-visible:ring-accent-soft after:absolute after:left-[2px] after:top-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
            </label>
            {creditOn && (
              <div className="mt-3">
                <Label htmlFor={`${uid}-limit`}>Cupo máximo</Label>
                <MoneyInput id={`${uid}-limit`} value={limit} onValue={(x) => { setLimit(x); setLimitError(null); }} placeholder="Ej. 200.000" error={limitError} aria-label="Cupo máximo de fiado" />
                {!limitError && <p className="mt-1 text-[12.5px] text-ink-2">Lo máximo que puede deber. Al llegar al cupo no se le fía más hasta que abone.</p>}
              </div>
            )}
            {!creditOn && limitError && <p className="mt-1 text-[12.5px] text-danger">{limitError}</p>}
          </fieldset>
        )}

        {formError && <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{formError}</p>}
        <div className="mt-5 flex gap-2">
          <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onClose}>Cancelar</Button>
          <Button type="submit" size="lg" className="flex-1" pending={pending} pendingText={editing ? "Guardando…" : "Creando…"}>{editing ? "Guardar cambios" : "Crear cliente"}</Button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function Field({ id, label, optional, icon, error, hint, children }: {
  id: string; label: string; optional?: boolean; icon: ReactNode; error?: string; hint?: string | null; children: ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}{optional && <span className="font-normal text-ink-3"> · opcional</span>}</Label>
      <div className="relative">
        <span className={clsx("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", error ? "text-danger" : "text-ink-3")}>{icon}</span>
        {children}
      </div>
      {error ? <p id={`${id}-err`} className="mt-1 text-[12.5px] text-danger">{error}</p>
        : hint ? <p id={`${id}-hint`} className="mt-1 text-[12.5px] text-ink-2">{hint}</p> : null}
    </div>
  );
}
