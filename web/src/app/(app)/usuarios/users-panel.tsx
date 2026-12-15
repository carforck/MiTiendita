"use client";
import { useState, useTransition, type ReactNode } from "react";
import clsx from "clsx";
import { KeyRound, Pencil, Plus, X } from "lucide-react";
import { Badge, Button, Card, Empty, Input, Label } from "@/components/ui";
import { tint } from "@/components/icons";
import { toast } from "@/components/toast";
import { ROLE_LABEL, type Role } from "@/domain/permissions";
import { avatarColor, initials, NAME_MAX, NAME_MIN, PASSWORD_MIN, USER_ROLES } from "@/domain/users";
import { ROLE_TINT } from "./role-style";
import { createUserAction, resetPasswordAction, updateUserAction } from "./actions";

export interface UserItem {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  sessions: number;
  createdAt: string;
}

type Mode = { kind: "create" } | { kind: "edit"; user: UserItem } | { kind: "password"; user: UserItem };

import { RecordActions } from "@/components/record-actions";

export function UsersPanel({ users, meId, header }: { users: UserItem[]; meId: number; header: ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const done = (text: string, detail?: string, tone: "success" | "info" = "success") => { setMode(null); toast[tone](text, { detail }); };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">{header}</div>
        <Button onClick={() => setMode({ kind: "create" })} aria-label="Nuevo usuario" className="mt-1">
          <Plus className="size-4" /> Nuevo usuario
        </Button>
      </div>

      <Card>
        {users.length === 0 ? <Empty title="Sin usuarios" /> : (
          <ul className="divide-y divide-line" aria-label="Usuarios">
            {users.map((u) => (
              <li key={u.id} className={clsx("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5", !u.active && "opacity-60")}>
                <Avatar id={u.id} name={u.name} />
                <div className="min-w-0 flex-1 basis-40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{u.name}</span>
                    {u.id === meId && <Badge tone="accent">Tú</Badge>}
                  </div>
                  <div className="truncate text-sm text-ink-2">{u.email}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:w-64">
                  <RoleBadge role={u.role} />
                  {u.active ? <Badge tone="ok">Activo</Badge> : <Badge tone="neutral">Inactivo</Badge>}
                </div>
                <div className="hidden w-32 text-sm text-ink-2 md:block">
                  <div className="text-[11px] uppercase tracking-wide text-ink-3">Alta</div>
                  <div className="tabular">{u.createdAt}</div>
                </div>
                <div className="ml-auto flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setMode({ kind: "edit", user: u })} aria-label={`Editar a ${u.name}`}>
                    <Pencil className="size-4" /><span className="hidden sm:inline">Editar</span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setMode({ kind: "password", user: u })} aria-label={`Restablecer contraseña de ${u.name}`}>
                    <KeyRound className="size-4" /><span className="hidden sm:inline">Contraseña</span>
                  </Button>
                  {u.id !== meId && <RecordActions entity="user" id={u.id} name={u.name} active={u.active} compact />}
                </div>
                <div className="w-full pl-14 text-xs text-ink-3 md:hidden">Alta: {u.createdAt}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {mode?.kind === "create" && <CreateDialog onClose={() => setMode(null)} onDone={done} />}
      {mode?.kind === "edit" && <EditDialog user={mode.user} isMe={mode.user.id === meId} onClose={() => setMode(null)} onDone={done} />}
      {mode?.kind === "password" && <PasswordDialog user={mode.user} onClose={() => setMode(null)} onDone={done} />}
    </>
  );
}

function Avatar({ id, name }: { id: number; name: string }) {
  return (
    <span aria-hidden className={clsx("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-white shadow-sm", tint(avatarColor(id)).solid)}>
      {initials(name)}
    </span>
  );
}

function RoleBadge({ role }: { role: Role }) {
  return <span className={clsx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", tint(ROLE_TINT[role]).tile)}>{ROLE_LABEL[role]}</span>;
}

function Dialog({ title, onClose, onSubmit, children, error, pending, submit, pendingText = "Guardando…" }: {
  title: string; onClose: () => void; onSubmit: (fd: FormData) => void; children: ReactNode; error: string | null; pending: boolean; submit: string; pendingText?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <form role="dialog" aria-modal aria-labelledby="usr-dlg-title"
        // onSubmit (no `action`): React 19 vacía el formulario tras una action y se perderían los datos si el servidor rechaza
        onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}
        className="relative max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[24px] bg-surface p-6 shadow-2xl sm:rounded-[24px]">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        <h2 id="usr-dlg-title" className="pr-8 text-lg font-semibold">{title}</h2>
        {children}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" pending={pending} pendingText={pendingText}>{submit}</Button>
      </form>
    </div>
  );
}

function RolePicker({ value, onChange, disabledOther }: { value: Role; onChange: (r: Role) => void; disabledOther?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-[13px] font-medium text-ink-2">Rol</legend>
      <div className="grid grid-cols-3 gap-2 text-sm">
        {USER_ROLES.map((r) => (
          <label key={r} className={clsx("flex cursor-pointer items-center justify-center rounded-xl border border-line py-2 text-center has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-disabled:cursor-not-allowed has-disabled:opacity-40")}>
            <input type="radio" name="role" value={r} checked={value === r} onChange={() => onChange(r)} disabled={disabledOther && r !== value} className="sr-only" aria-label={ROLE_LABEL[r]} />
            {ROLE_LABEL[r]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NameEmail({ name, email }: { name?: string; email?: string }) {
  return (
    <>
      <div><Label htmlFor="usr-name">Nombre</Label><Input id="usr-name" name="name" defaultValue={name} required minLength={NAME_MIN} maxLength={NAME_MAX} autoComplete="off" placeholder="Ej. Laura Gómez" autoFocus /></div>
      <div><Label htmlFor="usr-email">Correo</Label><Input id="usr-email" name="email" type="email" defaultValue={email} required maxLength={254} autoComplete="off" placeholder="laura@mitiendita.co" /></div>
    </>
  );
}

function PasswordField({ label }: { label: string }) {
  return (
    <div>
      <Label htmlFor="usr-pass">{label}</Label>
      <Input id="usr-pass" name="password" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" placeholder={`Mínimo ${PASSWORD_MIN} caracteres`} />
    </div>
  );
}

function CreateDialog({ onClose, onDone }: { onClose: () => void; onDone: (t: string, detail?: string) => void }) {
  const [role, setRole] = useState<Role>("cajero");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog title="Nuevo usuario" onClose={onClose} error={error} pending={pending} submit="Crear usuario" pendingText="Creando usuario…"
      onSubmit={(fd) => start(async () => {
        const r = await createUserAction({ name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), role, password: String(fd.get("password") ?? "") });
        if (r.ok) onDone(`Usuario ${String(fd.get("name")).trim()} creado`, `Rol ${ROLE_LABEL[role]} · ya puede entrar con su correo`); else setError(r.message);
      })}>
      <NameEmail />
      <RolePicker value={role} onChange={setRole} />
      <PasswordField label="Contraseña inicial" />
      <p className="text-xs text-ink-2">Entrégale la contraseña en persona. Podrás restablecerla cuando quieras.</p>
    </Dialog>
  );
}

function EditDialog({ user, isMe, onClose, onDone }: { user: UserItem; isMe: boolean; onClose: () => void; onDone: (t: string, detail?: string, tone?: "success" | "info") => void }) {
  const [role, setRole] = useState<Role>(user.role);
  const [active, setActive] = useState(user.active);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const lockSelf = isMe && user.role === "admin";
  return (
    <Dialog title={`Editar a ${user.name}`} onClose={onClose} error={error} pending={pending} submit="Guardar cambios"
      onSubmit={(fd) => start(async () => {
        const r = await updateUserAction(user.id, { name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), role, active });
        if (!r.ok) return setError(r.message);
        if (!r.data.changed) return onDone("No había cambios que guardar", undefined, "info");
        onDone(`Cambios de ${user.name} guardados`, r.data.sessionsClosed > 0 ? `Se ${r.data.sessionsClosed === 1 ? "cerró 1 sesión abierta" : `cerraron ${r.data.sessionsClosed} sesiones abiertas`}` : undefined);
      })}>
      <NameEmail name={user.name} email={user.email} />
      <RolePicker value={role} onChange={setRole} disabledOther={lockSelf} />
      <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
        <span>
          <span className="block text-sm font-medium">Cuenta activa</span>
          <span className="block text-xs text-ink-2">{isMe ? "No puedes desactivar tu propia cuenta." : "Si la desactivas no podrá entrar y se cierran sus sesiones."}</span>
        </span>
        <input type="checkbox" role="switch" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={isMe} aria-label="Cuenta activa"
          className="peer h-[31px] w-[51px] shrink-0 cursor-pointer appearance-none rounded-full bg-line transition before:block before:size-[27px] before:translate-x-[2px] before:translate-y-[2px] before:rounded-full before:bg-white before:shadow before:transition checked:bg-ok checked:before:translate-x-[22px] disabled:cursor-not-allowed disabled:opacity-50" />
      </label>
      {lockSelf && <p className="text-xs text-ink-2">No puedes quitarte el rol de administrador a ti mismo.</p>}
      {(role !== user.role || (user.active && !active)) && (
        <p className="rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn">Al guardar se cerrarán las sesiones abiertas de {user.name}.</p>
      )}
    </Dialog>
  );
}

function PasswordDialog({ user, onClose, onDone }: { user: UserItem; onClose: () => void; onDone: (t: string, detail?: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog title="Restablecer contraseña" onClose={onClose} error={error} pending={pending} submit="Restablecer" pendingText="Restableciendo…"
      onSubmit={(fd) => start(async () => {
        const p = String(fd.get("password") ?? "");
        if (p !== String(fd.get("confirm") ?? "")) return setError("Las contraseñas no coinciden.");
        const r = await resetPasswordAction(user.id, p);
        if (r.ok) onDone(`Contraseña de ${user.name} restablecida`, "Se cerraron sus sesiones abiertas"); else setError(r.message);
      })}>
      <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <Avatar id={user.id} name={user.name} />
        <div className="min-w-0"><div className="truncate font-medium">{user.name}</div><div className="truncate text-sm text-ink-2">{user.email}</div></div>
      </div>
      <PasswordField label="Nueva contraseña" />
      <div><Label htmlFor="usr-pass2">Repite la contraseña</Label><Input id="usr-pass2" name="confirm" type="password" required minLength={PASSWORD_MIN} maxLength={72} autoComplete="new-password" /></div>
      <p className="text-xs text-ink-2">Se cerrarán todas sus sesiones y tendrá que entrar con la nueva contraseña.</p>
    </Dialog>
  );
}
