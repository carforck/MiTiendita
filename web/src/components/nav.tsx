"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import clsx from "clsx";
import { PanelLeftClose, PanelLeftOpen, UserRound, House, Boxes, ClipboardList, Ellipsis, LayoutGrid, LogOut, Receipt, ReceiptText, ShieldCheck, ShoppingBag, Store, Truck, UserCog, Users, Wallet, X, CreditCard } from "lucide-react";
import type { Permission, Role } from "@/domain/permissions";
import { ROLE_LABEL, can } from "@/domain/permissions";
import { devRoleAction, logoutAction } from "@/app/actions";
import { tint, type Tint } from "@/components/icons";
import { LockScreen } from "@/components/lock-screen";
import { HistoryButtons, MobileTopBar, NavCoach, SwipeNav, useHistoryNav } from "@/components/nav-history";

type Item = { href: string; label: string; icon: typeof LayoutGrid; color: Tint; perm?: Permission; tab?: boolean };
/** Menú agrupado como Ajustes de macOS: de lo diario (vender) a lo administrativo. */
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [{ href: "/", label: "Inicio", icon: House, color: "indigo", tab: true }] },
  {
    title: "Mostrador",
    items: [
      { href: "/pos", label: "Vender", icon: ShoppingBag, color: "green", perm: "sale.create", tab: true },
      { href: "/caja", label: "Caja", icon: Wallet, color: "orange", perm: "cash.operate", tab: true },
      { href: "/ventas", label: "Ventas", icon: Receipt, color: "blue", perm: "sale.create", tab: true },
      { href: "/clientes", label: "Clientes", icon: Users, color: "pink", perm: "sale.create" },
      { href: "/gastos", label: "Gastos", icon: ReceiptText, color: "purple", perm: "expense.create" },
    ],
  },
  {
    title: "Inventario",
    items: [
      { href: "/productos", label: "Productos", icon: Boxes, color: "amber", perm: "product.manage", tab: true },
      { href: "/compras", label: "Compras", icon: Truck, color: "teal", perm: "purchase.manage", tab: true },
      { href: "/inventario", label: "Kardex", icon: ClipboardList, color: "red", perm: "stock.adjust", tab: true },
    ],
  },
  {
    title: "Administración",
    items: [
      { href: "/auditoria", label: "Auditoría", icon: ShieldCheck, color: "purple", perm: "audit.view" },
      { href: "/usuarios", label: "Usuarios", icon: UserCog, color: "gray", perm: "user.manage" },
      { href: "/metodos-pago", label: "Métodos de pago", icon: CreditCard, color: "indigo", perm: "settings.manage" },
    ],
  },
];

type Badges = Partial<Record<string, number>>;

function NavLink({ item, active, onClick, badge }: { item: Item; active: boolean; onClick?: () => void; badge?: number }) {
  const { href, label, icon: Icon, color } = item;
  return (
    <Link
      href={href}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "relative flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-[14px] transition md:[@media(max-height:840px)]:py-1",
        active ? "bg-black/[0.07] font-semibold text-ink" : "text-ink hover:bg-black/[0.04]",
      )}
    >
      <span className={clsx("grid size-7 shrink-0 place-items-center rounded-[8px] text-white shadow-sm", tint(color).solid)}>
        <Icon className="size-4" strokeWidth={2.1} />
      </span>
      <span className="sb-text flex-1 truncate">{label}</span>
      {!!badge && <span className="sb-only absolute left-7 top-1 size-2.5 rounded-full border-2 border-[#fafafc] bg-danger" aria-hidden />}
      {!!badge && <span className="sb-text tabular min-w-5 rounded-full bg-danger px-1.5 text-center text-[11px] font-semibold leading-5 text-white" aria-label={`${badge} pendientes`}>{badge}</span>}
    </Link>
  );
}

function Groups({ groups, active, onPick, badges }: { groups: typeof GROUPS; active: (href: string) => boolean; onPick?: () => void; badges?: Badges }) {
  return (
    <>
      {groups.map((g) => (
        <div key={g.title || "inicio"} className="mb-3">
          {g.title && <div className="sb-only mx-2 mb-2 border-t border-line" aria-hidden />}
          {g.title && <div className="sb-text mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-ink-2">{g.title}</div>}
          <div className="flex flex-col gap-0.5">
            {g.items.map((i) => <NavLink key={i.href} item={i} active={active(i.href)} onClick={onPick} badge={badges?.[i.href]} />)}
          </div>
        </div>
      ))}
    </>
  );
}

export function Nav({ user, devMode = false, badges, demoPin }: { user: { name: string; role: Role }; devMode?: boolean; badges?: Badges; demoPin?: string }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(user.role, i.perm)) })).filter((g) => g.items.length);
  const items = groups.flatMap((g) => g.items);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  // Móvil: hasta 5 pestañas; si el rol tiene más módulos, 4 pestañas + "Más"
  const tabs = items.length <= 5 ? items : items.filter((i) => i.tab).slice(0, 4);
  const hasMore = items.length > tabs.length;
  const moreActive = hasMore && !tabs.some((t) => active(t.href));
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  const history = useHistoryNav();
  useKeyboardFlag();
  return (
    <>
      <MobileTopBar nav={history} right={<>
        {devMode && <DevRoleSelect role={user.role} />}
        <AccountMenu name={user.name} role={user.role} initials={initials} active={path === "/perfil"} canLogout={!devMode} />
      </>} />
      <SwipeNav nav={history} />
      <NavCoach />
      <LockScreen name={user.name} noPassword={devMode} demoPin={demoPin} />
      {/* Barra lateral (tablet/escritorio) */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[var(--sb-w)] flex-col overflow-hidden transition-[width] duration-200 border-r border-line bg-[#fafafc]/90 px-3 py-5 backdrop-blur-xl md:flex">
        <div className="mb-5 flex items-center gap-2.5 pl-1">
          <Link href="/" title="Inicio" aria-label="MiTiendita, ir al inicio" className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] text-white shadow-sm shadow-[#34c759]/40">
            <Store className="size-[18px]" strokeWidth={2.2} />
          </Link>
          <div className="sb-text min-w-0 flex-1 leading-tight"><div className="font-semibold tracking-tight">MiTiendita</div><div className="text-[11px] text-ink-2">Market de barrio</div></div>
          <div className="sb-text"><HistoryButtons nav={history} /></div>
        </div>
        <nav className="-mx-1 flex-1 overflow-y-auto px-1" aria-label="Menú principal">
          <Groups groups={groups} active={active} badges={badges} />
        </nav>
        {devMode && <div className="sb-text"><DevRoleSwitch role={user.role} /></div>}
        <SidebarToggle />
        <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
          <Link href="/perfil" title="Mi perfil" aria-current={path === "/perfil" ? "page" : undefined}
            className={clsx("flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5", path === "/perfil" ? "bg-accent-soft" : "hover:bg-line/50")}>
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{initials}</div>
            <div className="sb-text min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-xs text-ink-2">{ROLE_LABEL[user.role]}</div>
            </div>
          </Link>
          {!devMode && <form action={logoutAction} className="sb-text">
            <button className="rounded-lg p-1.5 text-ink-2 hover:bg-line/50 hover:text-ink" aria-label="Cerrar sesión">
              <LogOut className="size-4" />
            </button>
          </form>}
        </div>
      </aside>

      {/* Barra de pestañas (móvil, estilo iOS) */}
      <nav aria-label="Menú" className="hide-on-kb no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-glass pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        {tabs.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
            onClick={(e) => { if (path === href) { e.preventDefault(); scrollToTop(); } }} className={clsx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium", active(href) ? "text-accent" : "text-ink-2")}>
            {!!badges?.[href] && <Dot />}
            <Icon className="size-6" strokeWidth={active(href) ? 2.1 : 1.7} />
            {label}
          </Link>
        ))}
        {hasMore && (
          <button onClick={() => setMore(true)} aria-expanded={more} className={clsx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium", moreActive ? "text-accent" : "text-ink-2")}>
            {items.some((i) => !tabs.includes(i) && badges?.[i.href]) && <Dot />}
            <Ellipsis className="size-6" strokeWidth={moreActive ? 2.1 : 1.7} />
            Más
          </button>
        )}
      </nav>

      {/* Hoja "Más" (móvil): el menú completo agrupado */}
      {more && (
        <div className="no-print fixed inset-0 z-50 flex items-end md:hidden">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setMore(false)} />
          <div role="dialog" aria-modal aria-label="Menú completo" className="relative max-h-[85dvh] w-full overflow-y-auto rounded-t-[24px] bg-surface px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" aria-hidden />
            <div className="mb-4 flex items-center gap-3 px-2">
              <div className="grid size-10 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">{initials}</div>
              <Link href="/perfil" onClick={() => setMore(false)} className="min-w-0 flex-1"><div className="truncate font-medium">{user.name}</div><div className="text-xs text-accent">{ROLE_LABEL[user.role]} · Ver mi perfil</div></Link>
              <button onClick={() => setMore(false)} className="rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
            </div>
            <Groups groups={groups} active={active} onPick={() => setMore(false)} badges={badges} />
            {!devMode && <form action={logoutAction} className="mt-2 border-t border-line pt-3">
              <button className="flex w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-[14px] text-danger"><LogOut className="size-4" /> Cerrar sesión</button>
            </form>}
          </div>
        </div>
      )}
    </>
  );
}

/** Pestaña activa tocada de nuevo: sube al principio de la página y de las listas con scroll propio. */
function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelectorAll<HTMLElement>("main .overflow-y-auto").forEach((el) => el.scrollTo({ top: 0, behavior: "smooth" }));
}

/** Marca <html data-kb="open"> mientras el teclado en pantalla del celular está abierto. */
function useKeyboardFlag() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const check = () => {
      const open = window.innerHeight - vv.height > 150 && matchMedia("(max-width: 1023px)").matches;
      if (open) document.documentElement.dataset.kb = "open"; else delete document.documentElement.dataset.kb;
    };
    vv.addEventListener("resize", check); check();
    return () => { vv.removeEventListener("resize", check); delete document.documentElement.dataset.kb; };
  }, []);
}

/** Círculo con iniciales (móvil): menú con Mi perfil y Cerrar sesión. */
function AccountMenu({ name, role, initials, active, canLogout }: { name: string; role: Role; initials: string; active: boolean; canLogout: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Mi cuenta: ${name}`}
        className={clsx("grid size-8 place-items-center rounded-full text-[11px] font-semibold", active || open ? "bg-accent text-white" : "bg-accent-soft text-accent")}>
        {initials}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div role="menu" className="absolute right-0 top-10 z-50 w-60 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="border-b border-line px-4 py-3">
              <div className="truncate text-sm font-semibold">{name}</div>
              <div className="text-xs text-ink-2">{ROLE_LABEL[role]}</div>
            </div>
            <Link role="menuitem" href="/perfil" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-3 text-[15px] active:bg-surface-2">
              <UserRound className="size-[18px] text-accent" /> Mi perfil
            </Link>
            {canLogout ? (
              <form action={logoutAction} className="border-t border-line">
                <button role="menuitem" className="flex w-full items-center gap-3 px-4 py-3 text-[15px] text-danger active:bg-surface-2">
                  <LogOut className="size-[18px]" /> Cerrar sesión
                </button>
              </form>
            ) : (
              <p className="border-t border-line px-4 py-3 text-xs text-ink-2">Modo prueba: cambia de rol con el selector.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Contraer/expandir la barra lateral; la preferencia queda en este dispositivo. */
function SidebarToggle() {
  const toggle = () => {
    const el = document.documentElement;
    const collapsed = getComputedStyle(el).getPropertyValue("--sb-w").trim() !== "15rem";
    const next = collapsed ? "open" : "collapsed";
    el.dataset.sb = next;
    try { localStorage.setItem("mt-sb", next); } catch {}
  };
  return (
    <button type="button" onClick={toggle} title="Contraer o expandir el menú"
      className="mt-2 flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-[13px] text-ink-2 transition hover:bg-black/[0.04] hover:text-ink">
      <span className="grid size-7 shrink-0 place-items-center">
        <PanelLeftClose className="sb-text size-[18px]" /><PanelLeftOpen className="sb-only size-[18px]" />
      </span>
      <span className="sb-text">Contraer menú</span>
      <span className="sr-only">Contraer o expandir el menú</span>
    </button>
  );
}

function Dot() {
  return <span className="absolute left-1/2 top-1.5 ml-2 size-2 rounded-full bg-danger" aria-hidden />;
}

/** Selector de rol compacto para la barra superior del móvil (modo prueba). */
function DevRoleSelect({ role }: { role: Role }) {
  const [pending, start] = useTransition();
  return (
    <select
      value={role} disabled={pending} aria-label="Modo prueba: ver como"
      onChange={(e) => { const r = e.target.value; start(() => devRoleAction(r)); }}
      className="h-8 rounded-lg border border-warn/40 bg-warn/10 px-1.5 text-[12px] font-medium text-warn outline-none"
    >
      {(["admin", "cajero", "comprador"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r].replace("Administrador", "Admin")}</option>)}
    </select>
  );
}

/** Selector de rol del modo prueba (AUTH_DISABLED=true). */
function DevRoleSwitch({ role, compact }: { role: Role; compact?: boolean }) {
  const roles: Role[] = ["admin", "cajero", "comprador"];
  return (
    <div className={clsx("rounded-xl border border-warn/40 bg-warn/10 p-2", compact && "shadow-sm backdrop-blur-xl")}>
      {!compact && <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-warn">Modo prueba · ver como</div>}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/70 p-0.5">
        {roles.map((r) => (
          <form key={r} action={devRoleAction.bind(null, r)}>
            <button
              aria-pressed={r === role}
              className={clsx("w-full rounded-md py-1 text-[12px] font-medium transition", r === role ? "bg-white text-ink shadow-sm" : "text-ink-2 hover:text-ink")}
            >
              {ROLE_LABEL[r].replace("Administrador", "Admin")}
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}
