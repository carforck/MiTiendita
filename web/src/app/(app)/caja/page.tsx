import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { openSessionOf, sessionMoves } from "@/server/cash";
import { expectedCash } from "@/domain/cash";
import { can } from "@/domain/permissions";
import { PageHeader } from "@/components/ui";
import { Clock } from "@/components/clock";
import { CashPanel } from "./cash-panel";
import { SessionsTable } from "./sessions-table";

export const metadata = { title: "Caja" };

export default async function CajaPage() {
  const user = await requirePage("cash.operate");
  const session = await openSessionOf(user.id);
  const moves = session ? await sessionMoves(session.id) : [];
  const audit = can(user.role, "cash.audit");
  const history = await db
    .select({ s: schema.cashSessions, userName: schema.users.name })
    .from(schema.cashSessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.cashSessions.userId))
    .where(audit ? undefined : eq(schema.cashSessions.userId, user.id))
    .orderBy(desc(schema.cashSessions.id))
    .limit(30);
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader title="Caja" subtitle={session ? `Turno #${session.id} abierto` : "No tienes un turno abierto"} actions={<Clock />} />
      <CashPanel
        session={session ? { id: session.id, openedAt: session.openedAt.toISOString(), opening: session.openingAmount } : null}
        moves={moves.map((m) => ({ id: m.id, type: m.type, amount: m.amount, note: m.note, saleId: m.saleId, at: m.createdAt.toISOString() }))}
        expected={session ? expectedCash(moves) : 0}
      />
      <h2 className="mb-3 mt-10 text-lg font-semibold">{audit ? "Turnos de todos los cajeros" : "Mis turnos"}</h2>
      <SessionsTable rows={history.map(({ s, userName }) => ({ id: s.id, userName, openedAt: s.openedAt.toISOString(), closedAt: s.closedAt?.toISOString() ?? null, expected: s.expected, counted: s.counted, difference: s.difference }))} />
    </div>
  );
}
