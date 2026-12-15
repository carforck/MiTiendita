import Link from "next/link";
import { CalendarDays, ChevronRight, CircleCheck, CircleX, Grid3x3, KeyRound, LogOut, Receipt, ShieldCheck, Wallet } from "lucide-react";
import { authDisabled, requirePage } from "@/server/auth";
import { myProfile } from "@/server/profile";
import { hasPin } from "@/server/users";
import { logoutAction } from "@/app/actions";
import { PERMISSIONS, ROLE_LABEL, can } from "@/domain/permissions";
import { PERMISSION_LABEL } from "@/domain/users";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDateTime, formatMoney, formatTime } from "@/lib/format";
import { PasswordForm } from "./password-form";
import { PinForm } from "./pin-form";

export const metadata = { title: "Mi perfil" };

const ROLE_TEXT = {
  admin: "Ves y auditas toda la tienda: ventas, caja, inventario, gastos, usuarios y reportes.",
  cajero: "Registras ventas, manejas tu turno de caja, tus clientes y los gastos que pagues con la caja.",
  comprador: "Manejas productos, proveedores y compras para reponer la mercancía.",
} as const;
const ROLE_TONE = { admin: "accent", cajero: "ok", comprador: "warn" } as const;

export default async function PerfilPage() {
  const user = await requirePage();
  const [p, pin] = await Promise.all([myProfile(user), hasPin(user.id)]);
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  const sells = can(user.role, "sale.create");

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="Mi perfil" subtitle="Tu cuenta, tu actividad y lo que puedes hacer en la tienda" />

      <Card className="mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#5ac8fa] to-[#007aff] text-xl font-semibold text-white shadow-sm">{initials}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">{user.name}</h2>
            <Badge tone={ROLE_TONE[user.role]}>{ROLE_LABEL[user.role]}</Badge>
          </div>
          <div className="truncate text-sm text-ink-2">{user.email}</div>
          <p className="mt-1 text-sm text-ink-2">{ROLE_TEXT[user.role]}</p>
        </div>
        </div>
        {authDisabled ? (
          <span className="text-xs text-ink-2 sm:max-w-40">Modo prueba: cambia de rol con «Ver como»</span>
        ) : (
          <form action={logoutAction}>
            <button className="flex w-full items-center justify-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm font-medium text-danger hover:bg-danger/5 sm:w-auto">
              <LogOut className="size-4" /> Cerrar sesión
            </button>
          </form>
        )}
      </Card>

      {sells && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2"><Receipt className="size-4 text-accent" /> Mis ventas hoy</div>
            <div className="tabular mt-1.5 text-2xl font-semibold">{formatMoney(p.today.total)}</div>
            <div className="text-xs text-ink-2">{p.today.n} {p.today.n === 1 ? "venta" : "ventas"}</div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2"><CalendarDays className="size-4 text-accent" /> Últimos 30 días</div>
            <div className="tabular mt-1.5 text-2xl font-semibold">{formatMoney(p.month.total)}</div>
            <div className="text-xs text-ink-2">{p.month.n} {p.month.n === 1 ? "venta" : "ventas"}</div>
          </Card>
          <Link href="/caja" className="block">
            <Card className="h-full p-4 transition hover:border-accent/40">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2"><Wallet className="size-4 text-[#ff9500]" /> Mi turno de caja</div>
              <div className="mt-1.5 text-lg font-semibold">{p.openShift ? "Abierto" : "Cerrado"}</div>
              <div className="text-xs text-ink-2">{p.openShift ? `Desde las ${formatTime(p.openShift.openedAt)}` : "Ábrelo para empezar a vender"}</div>
            </Card>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-accent" /> Lo que puedes hacer</h3>
          <ul className="space-y-1.5 text-sm">
            {PERMISSIONS.map((perm) => {
              const ok = can(user.role, perm);
              return (
                <li key={perm} className={ok ? "flex items-start gap-2" : "flex items-start gap-2 text-ink-3"}>
                  {ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok" /> : <CircleX className="mt-0.5 size-4 shrink-0" />}
                  <span>{PERMISSION_LABEL[perm]}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 font-semibold"><KeyRound className="size-4 text-accent" /> Cambiar contraseña</h3>
            {authDisabled && <p className="mb-3 text-sm text-ink-2">En modo prueba no se usa contraseña.</p>}
            <PasswordForm disabled={authDisabled} />
          </Card>

          <Card className="p-5" id="pin-desbloqueo">
            <h3 className="mb-2 flex items-center gap-2 font-semibold"><Grid3x3 className="size-4 text-accent" /> PIN de desbloqueo</h3>
            <PinForm hasPin={pin} noPassword={authDisabled} />
          </Card>

          {sells && (
            <Card className="p-5">
              <h3 className="mb-2 flex items-center gap-2 font-semibold"><Receipt className="size-4 text-accent" /> Mis últimas ventas</h3>
              {p.recent.length === 0 ? (
                <p className="text-sm text-ink-2">Aún no tienes ventas.</p>
              ) : (
                <ul className="-mx-2 divide-y divide-line">
                  {p.recent.map((s) => (
                    <li key={s.id}>
                      <Link href={`/ventas/${s.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                        <span className="text-sm text-ink-2">#{s.id}</span>
                        <span className="flex-1 text-sm">{formatDateTime(s.createdAt)}</span>
                        {s.status !== "completed" && <Badge tone="danger">Anulada</Badge>}
                        <span className="tabular text-sm font-medium">{formatMoney(s.total)}</span>
                        <ChevronRight className="size-4 text-ink-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {p.memberSince && <p className="px-1 text-xs text-ink-2">Cuenta creada el {formatDateTime(p.memberSince)}</p>}
        </div>
      </div>
    </div>
  );
}
