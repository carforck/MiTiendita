import Link from "next/link";
import clsx from "clsx";
import { ChevronRight, HandCoins, SearchX, Users } from "lucide-react";
import { requirePage } from "@/server/auth";
import { listCustomers } from "@/server/customers";
import { listReceivables } from "@/server/credit";
import { debtAge } from "@/domain/credit";
import { can } from "@/domain/permissions";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { CustomerAvatar } from "./avatar";
import { NewCustomerButton } from "./buttons";
import { SearchBox } from "./search-box";

export const metadata = { title: "Clientes" };

const dateFmt = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  const user = await requirePage("sale.create");
  const sp = await searchParams;
  const raw = sp.q;
  const q = (Array.isArray(raw) ? raw[0] : raw ?? "").slice(0, 80);
  const debtors = sp.f === "por-cobrar";
  const all = can(user.role, "sale.view_all");
  const header = (subtitle: string) => (
    <>
      <PageHeader title="Clientes" subtitle={subtitle} actions={<NewCustomerButton canManageCredit={can(user.role, "credit.manage")} />} />
      <nav aria-label="Vista" className="mb-4 inline-grid grid-cols-2 rounded-xl bg-black/[0.05] p-1 text-sm">
        <Link href="/clientes" aria-current={!debtors ? "page" : undefined} className={clsx("rounded-[9px] px-4 py-1.5 text-center font-medium transition", !debtors ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>Todos</Link>
        <Link href="/clientes?f=por-cobrar" aria-current={debtors ? "page" : undefined} className={clsx("rounded-[9px] px-4 py-1.5 text-center font-medium transition", debtors ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>Por cobrar</Link>
      </nav>
    </>
  );

  if (debtors) {
    const list = await listReceivables();
    const sum = list.reduce((t, r) => t + r.balance, 0);
    const now = new Date();
    return (
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        {header(list.length ? `Por cobrar: ${formatMoney(sum)} en ${plural(list.length, "cliente", "clientes")}` : "Nadie debe fiado")}
        {list.length === 0 ? (
          <Card><Empty icon={<HandCoins className="size-8" />} title="Nadie debe">Cuando fíes una venta, el cliente aparecerá aquí hasta que pague.</Empty></Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {list.map((c) => {
                const age = c.oldest ? debtAge(c.oldest, now) : null;
                const over = c.enabled && c.balance > c.limit;
                return (
                  <li key={c.id}>
                    <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2 active:bg-surface-2 md:px-5">
                      <CustomerAvatar id={c.id} name={c.name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><span className="truncate text-[15px] font-medium">{c.name}</span>{!c.enabled && <Badge>Fiado desactivado</Badge>}{over && <Badge tone="danger">Pasó el cupo</Badge>}</div>
                        <div className="tabular truncate text-[13px] text-ink-2">
                          {age ? <>Debe desde <span className={clsx(age.days >= 30 ? "font-medium text-danger" : age.days >= 15 ? "font-medium text-[#a35a00]" : "")}>{age.label}</span></> : "—"}
                          {c.enabled ? ` · cupo ${formatMoney(c.limit)}` : ""}{c.phone ? "" : " · sin celular"}
                        </div>
                      </div>
                      <div className="tabular text-right text-[16px] font-semibold text-[#d30f45]">{formatMoney(c.balance)}</div>
                      <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  const { rows, more, total } = await listCustomers(user, q);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      {header(`${plural(total, "cliente", "clientes")} · ${all ? "compras de toda la tienda" : "compras hechas contigo"}`)}
      <div className="mb-4"><SearchBox initial={q} /></div>

      {rows.length === 0 ? (
        <Card>
          {q ? <Empty icon={<SearchX className="size-8" />} title="Sin resultados">No hay clientes que coincidan con «{q}».</Empty>
            : <Empty icon={<Users className="size-8" />} title="Aún no hay clientes">Crea el primero con «Nuevo cliente».</Empty>}
        </Card>
      ) : (
        <>
          {/* Móvil: lista tipo iOS */}
          <Card className="overflow-hidden lg:hidden">
            <ul className="divide-y divide-line">
              {rows.map((c) => (
                <li key={c.id}>
                  <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition active:bg-surface-2">
                    <CustomerAvatar id={c.id} name={c.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate text-[15px] font-medium">{c.name}</span>{!c.active && <Badge>Inactivo</Badge>}{c.creditBalance > 0 && <Badge tone="danger">Debe {formatMoney(c.creditBalance)}</Badge>}</div>
                      <div className="tabular truncate text-[13px] text-ink-2">{[c.docId, c.phone].filter(Boolean).join(" · ") || "Sin documento"}</div>
                    </div>
                    <div className="text-right">
                      <div className="tabular text-[15px] font-semibold">{formatMoney(c.spent)}</div>
                      <div className="text-[12px] text-ink-2">{plural(c.purchases, "compra", "compras")}</div>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          {/* Escritorio: tabla */}
          <Card className="hidden overflow-x-auto lg:block">
            <table className="tabular w-full text-sm">
              <caption className="sr-only">Clientes</caption>
              <thead className="text-left text-xs text-ink-2">
                <tr className="border-b border-line">
                  <th scope="col" className="px-5 py-3 font-medium">Cliente</th>
                  <th scope="col" className="px-3 py-3 font-medium">Documento</th>
                  <th scope="col" className="px-3 py-3 font-medium">Celular</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Compras</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Total comprado</th>
                  <th scope="col" className="px-3 py-3 font-medium">Última compra</th>
                  <th scope="col" className="w-10 px-3 py-3"><span className="sr-only">Abrir</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id} className="group relative transition hover:bg-surface-2">
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-3">
                        <CustomerAvatar id={c.id} name={c.name} size="sm" />
                        <div className="min-w-0">
                          {/* El enlace cubre toda la fila */}
                          <Link href={`/clientes/${c.id}`} className="font-medium after:absolute after:inset-0 focus-visible:outline-none">{c.name}</Link>{!c.active && <> <Badge>Inactivo</Badge></>}{c.creditBalance > 0 && <> <Badge tone="danger">Debe {formatMoney(c.creditBalance)}</Badge></>}
                          {c.email && <div className="truncate text-xs text-ink-2">{c.email}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{c.docId ?? "—"}</td>
                    <td className="px-3 py-2.5 text-ink-2">{c.phone ?? "—"}</td>
                    <td className="px-3 py-2.5 text-right">{c.purchases}</td>
                    <td className="px-3 py-2.5 text-right font-medium">{formatMoney(c.spent)}</td>
                    <td className="px-3 py-2.5 text-ink-2">{c.lastPurchase ? dateFmt.format(c.lastPurchase) : "—"}</td>
                    <td className="px-3 py-2.5"><ChevronRight className="size-4 text-ink-3 group-hover:text-ink-2" aria-hidden /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {more && <p className="mt-3 text-center text-xs text-ink-2">Se muestran los primeros {rows.length}. Afina la búsqueda para ver más.</p>}
        </>
      )}
    </div>
  );
}
