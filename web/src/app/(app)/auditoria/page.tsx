import { desc } from "drizzle-orm";
import { Archive, ArchiveRestore, Trash2, Ban, CircleCheck, CircleX, DollarSign, KeyRound, LogIn, Pencil, Plus, ReceiptText, RotateCcw, SlidersHorizontal, UserCog, Wallet, Truck, Factory, HandCoins } from "lucide-react";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { Card, Empty, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Auditoría" };
const ICON: Record<string, typeof Plus> = { create: Plus, update: Pencil, price_change: DollarSign, role_change: UserCog, password_reset: KeyRound, password_help: KeyRound, password_change: KeyRound, delete: Trash2, deactivate: Archive, activate: ArchiveRestore, void: Ban, stock_adjustment: SlidersHorizontal, open: Wallet, close: Wallet, cash_in: Wallet, cash_out: Wallet, login: LogIn, credit_terms: HandCoins, credit_payment: HandCoins };

export default async function AuditoriaPage() {
  await requirePage("audit.view");
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(300);
  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="Auditoría" subtitle="Registro de operaciones sensibles, escrito en la misma transacción que la operación." />
      <Card>
        {rows.length === 0 ? <Empty title="Sin eventos todavía" /> : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const I = r.entity === "expense" ? (r.action === "approve" ? CircleCheck : r.action === "reject" ? CircleX : ReceiptText) : r.entity === "sale_return" ? RotateCcw : r.entity === "purchase" ? Truck : r.entity === "supplier" && r.action === "create" ? Factory : ICON[r.action] ?? Plus;
              return (
                <li key={r.id} className="flex gap-3 px-5 py-3">
                  <div className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${r.action === "void" || r.action === "reject" ? "bg-danger/12 text-danger" : r.entity === "expense" ? (r.action === "approve" ? "bg-ok/15 text-ok" : "bg-[#af52de]/12 text-[#8944ab]") : r.entity === "sale_return" ? "bg-warn/15 text-warn" : "bg-accent-soft text-accent"}`}><I className="size-4" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm">{r.summary}</div>
                    <div className="text-xs text-ink-2">{r.userName} · {formatDateTime(r.createdAt)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
