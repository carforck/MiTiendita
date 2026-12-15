import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { openSessionOf } from "@/server/cash";
import { listExpenses, supplierOptions } from "@/server/expenses";
import { sessionBreakdown } from "@/domain/cash";
import { can } from "@/domain/permissions";
import { PageHeader } from "@/components/ui";
import { Clock } from "@/components/clock";
import { CashPanel } from "./cash-panel";
import { SessionsTable } from "./sessions-table";

export const metadata = { title: "Caja" };

export default async function CajaPage() {
  const user = await requirePage("cash.operate");
  const session = await openSessionOf(user.id);
  const canExpense = can(user.role, "expense.create");
  // Movimientos con el tipo del gasto (para separar gastos de pagos a proveedores en el arqueo)
  const moves = session
    ? await db
        .select({ m: schema.cashMoves, expenseKind: schema.expenses.kind })
        .from(schema.cashMoves)
        .leftJoin(schema.expenses, eq(schema.expenses.id, schema.cashMoves.expenseId))
        .where(eq(schema.cashMoves.sessionId, session.id))
        .orderBy(schema.cashMoves.id)
    : [];
  const breakdown = sessionBreakdown(moves.map(({ m, expenseKind }) => ({ type: m.type, amount: m.amount, pocket: m.pocket, expenseKind })));
  const hasFund = !!session && (session.fundOpening > 0 || moves.some(({ m }) => m.pocket === "fund"));
  const [expenses, suppliers] = session && canExpense ? await Promise.all([listExpenses(user, { sessionId: session.id }), supplierOptions()]) : [[], []];

  const audit = can(user.role, "cash.audit");
  const spent = sql<number>`(select coalesce(sum(e.amount),0) from expenses e where e.session_id = ${schema.cashSessions.id})`.mapWith(Number);
  const history = await db
    .select({ s: schema.cashSessions, userName: schema.users.name, spent })
    .from(schema.cashSessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.cashSessions.userId))
    .where(audit ? undefined : eq(schema.cashSessions.userId, user.id))
    .orderBy(desc(schema.cashSessions.id))
    .limit(30);
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader title="Caja" subtitle={session ? `Turno #${session.id} abierto` : "No tienes un turno abierto"} actions={<Clock />} />
      <CashPanel
        session={session ? { id: session.id, openedAt: session.openedAt.toISOString(), hasFund } : null}
        moves={moves.map(({ m, expenseKind }) => ({ id: m.id, type: m.type, amount: m.amount, pocket: m.pocket, expenseKind, note: m.note, saleId: m.saleId, at: m.createdAt.toISOString() }))}
        breakdown={breakdown}
        expenses={expenses}
        suppliers={suppliers}
        canExpense={canExpense}
        blind={!audit}
      />
      <h2 className="mb-3 mt-10 text-lg font-semibold">{audit ? "Turnos de todos los cajeros" : "Mis turnos"}</h2>
      <SessionsTable
        rows={history.map(({ s, userName, spent }) => ({
          id: s.id, userName, openedAt: s.openedAt.toISOString(), closedAt: s.closedAt?.toISOString() ?? null,
          expected: s.expected, counted: s.counted, difference: s.difference, spent,
          fundOpening: s.fundOpening, fundDifference: s.fundDifference,
        }))}
      />
    </div>
  );
}
