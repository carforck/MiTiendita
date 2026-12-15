"use client";
import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Hoja inferior en móvil, ventana centrada en escritorio (mismo estilo que los diálogos de Ventas/Productos). */
export function Sheet({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const id = useId();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  // En <body>: un ancestro con backdrop-blur/transform anclaría el "fixed" a él y la hoja quedaría fuera de lugar
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center text-left sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog" aria-modal aria-labelledby={id}
        className={`relative flex max-h-[88dvh] w-full flex-col rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px] ${wide ? "max-w-lg" : "max-w-md"}`}
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-4 sm:pt-6">
          <div><h2 id={id} className="text-lg font-semibold">{title}</h2>{subtitle && <p className="text-sm text-ink-2">{subtitle}</p>}</div>
          <button type="button" onClick={onClose} className="rounded-full bg-surface-2 p-1.5 text-ink-2 hover:text-ink" aria-label="Cerrar"><X className="size-4" /></button>
        </div>
        <div className="overflow-y-auto overflow-x-hidden px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
