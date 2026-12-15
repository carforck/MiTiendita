import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={clsx("rounded-[var(--radius-card)] border border-line bg-surface shadow-card", className)} {...p} />;
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:brightness-110 active:brightness-95",
  secondary: "bg-surface-2 text-ink border border-line hover:bg-line/40",
  ghost: "text-ink-2 hover:bg-line/50 hover:text-ink",
  danger: "bg-danger text-white hover:brightness-110",
};
/**
 * `pending`: proceso en curso → deshabilitado, con spinner y `pendingText` en gerundio («Guardando…»).
 */
export function Button({ variant = "primary", size = "md", className, pending, pendingText, children, disabled, ...p }: ComponentProps<"button"> & {
  variant?: Variant; size?: "sm" | "md" | "lg"; pending?: boolean; pendingText?: ReactNode;
}) {
  return (
    <button
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={clsx(
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-5 text-[15px]",
        variants[variant],
        pending && "disabled:opacity-70",
        className,
      )}
      {...p}
    >
      {pending ? <><Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />{pendingText ?? children}</> : children}
    </button>
  );
}

export function Input({ className, ...p }: ComponentProps<"input">) {
  return (
    <input
      className={clsx(
        "h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-ink outline-none transition placeholder:text-ink-3 focus:border-accent focus:bg-surface focus:ring-4 focus:ring-accent-soft",
        className,
      )}
      {...p}
    />
  );
}

export function Label({ className, ...p }: ComponentProps<"label">) {
  return <label className={clsx("mb-1.5 block text-[13px] font-medium text-ink-2", className)} {...p} />;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "danger" | "accent"; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-line/60 text-ink-2",
        tone === "ok" && "bg-ok/15 text-ok",
        tone === "warn" && "bg-warn/15 text-warn",
        tone === "danger" && "bg-danger/15 text-danger",
        tone === "accent" && "bg-accent-soft text-accent",
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2">
        {icon}
        {label}
      </div>
      <div className="tabular mt-2 text-[26px] font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-2">{hint}</div>}
    </Card>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-ink-2">
      {icon && <div className="text-ink-3">{icon}</div>}
      <div className="font-medium text-ink">{title}</div>
      {children && <div className="text-sm">{children}</div>}
    </div>
  );
}
