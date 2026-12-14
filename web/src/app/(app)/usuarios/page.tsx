import { Check, Minus } from "lucide-react";
import clsx from "clsx";
import { requirePage } from "@/server/auth";
import { listUsers } from "@/server/users";
import { ROLE_LABEL } from "@/domain/permissions";
import { PERMISSION_LABEL, permissionMatrix } from "@/domain/users";
import { Card, PageHeader } from "@/components/ui";
import { tint } from "@/components/icons";
import { ROLE_TINT } from "./role-style";
import { UsersPanel } from "./users-panel";

export const metadata = { title: "Usuarios" };

const dateFmt = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
const ROLE_HINT = {
  admin: "Dueño o encargado: acceso total.",
  cajero: "Vende y maneja su propio turno de caja.",
  comprador: "Mantiene catálogo, compras e inventario.",
} as const;

export default async function UsuariosPage() {
  const me = await requirePage("user.manage");
  const users = await listUsers();
  const activeCount = users.filter((u) => u.active).length;
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <UsersPanel
        meId={me.id}
        header={<PageHeader title="Usuarios" subtitle={`${activeCount} activos de ${users.length} · solo el administrador gestiona cuentas`} />}
        users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, sessions: u.sessions, createdAt: dateFmt.format(u.createdAt) }))}
      />

      <h2 className="mb-1 mt-10 text-lg font-semibold">Qué puede hacer cada rol</h2>
      <p className="mb-4 text-sm text-ink-2">Los permisos vienen fijados por el rol. Revísalos antes de asignar un rol a alguien.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {permissionMatrix().map(({ role, granted, denied }) => (
          <Card key={role} className="p-5" aria-labelledby={`role-${role}`}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 id={`role-${role}`} className="font-semibold">
                <span className={clsx("rounded-full px-2.5 py-1 text-[13px] font-semibold", tint(ROLE_TINT[role]).tile)}>{ROLE_LABEL[role]}</span>
              </h3>
              <span className="tabular text-xs text-ink-2">{granted.length} de {granted.length + denied.length} permisos</span>
            </div>
            <p className="mb-3 mt-2 text-[13px] text-ink-2">{ROLE_HINT[role]}</p>
            <ul className="space-y-1.5 text-sm" aria-label={`Permisos de ${ROLE_LABEL[role]}`}>
              {granted.map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                  <span>{PERMISSION_LABEL[p]}<span className="sr-only"> (permitido)</span></span>
                </li>
              ))}
              {denied.map((p) => (
                <li key={p} className="flex items-start gap-2 text-ink-3">
                  <Minus className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{PERMISSION_LABEL[p]}<span className="sr-only"> (no permitido)</span></span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
