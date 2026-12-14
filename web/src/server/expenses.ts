import "server-only";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { expectedCash } from "@/domain/cash";
import {
  canPayFrom, EXPENSE_ERROR_MSG, KIND_LABEL, PAID_FROM_LABEL, REVIEW_NOTE_MAX, REVIEW_NOTE_MIN, validateExpense, validReviewNote,
  type ExpenseInput, type ExpenseStatus,
} from "@/domain/expenses";
import { formatMoney } from "@/domain/money";
import { can } from "@/domain/permissions";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { openSessionOf, sessionMoves } from "./cash";
import { BizError } from "./errors";
import { toWebp } from "./image-processing";

const e = schema.expenses;
/** Soporte legible (factura/recibo): hasta 1280 px de lado, sin recortar. */
const RECEIPT_SIZE = 1280;

/** El cajero solo ve lo suyo; quien revisa ve todo. */
export const canSeeAll = (user: SessionUser) => can(user.role, "expense.review");
const scopeOf = (user: SessionUser): SQL | undefined => (canSeeAll(user) ? undefined : eq(e.userId, user.id));

export const expenseImageUrl = (id: number, imageAt: Date | string | null | undefined) =>
  imageAt ? `/img/gasto/${id}?v=${new Date(imageAt).getTime()}` : null;

/**
 * Registra un gasto o pago a proveedor (queda pendiente de aprobación). Si sale de la caja o del fondo aparte,
 * exige turno abierto del usuario, bloquea el turno, valida lo disponible en ese bolsillo y deja el movimiento
 * de caja en la misma transacción. Transferencia/otro no toca el efectivo (se asocia al turno si hay uno abierto).
 */
export async function createExpense(user: SessionUser, input: ExpenseInput, image?: Buffer | null) {
  if (!can(user.role, "expense.create")) throw new BizError("forbidden", "No tienes permiso para registrar gastos.");
  const v = validateExpense(input);
  if (!v.ok) throw new BizError(v.error, EXPENSE_ERROR_MSG[v.error]);
  const x = v.value;
  // La foto se procesa antes de abrir la transacción (sharp es lento y no debe retener el bloqueo del turno)
  const img = image && image.length ? await toWebp(image, { size: RECEIPT_SIZE, square: false, quality: 78 }) : null;

  return db.transaction(async (tx) => {
    let session = await openSessionOf(user.id, tx);
    const pocket = x.paidFrom === "other" ? null : x.paidFrom;
    if (pocket) {
      if (!session) throw new BizError("no_cash", "Para pagar con efectivo de la caja o del fondo aparte abre tu turno primero.");
      [session] = await tx.select().from(schema.cashSessions).where(eq(schema.cashSessions.id, session.id)).for("update");
      const moves = await sessionMoves(session.id, tx);
      if (pocket === "fund" && session.fundOpening <= 0 && !moves.some((m) => m.pocket === "fund")) {
        throw new BizError("no_fund", "Este turno no tiene fondo aparte para proveedores.");
      }
      const available = expectedCash(moves, pocket);
      if (!canPayFrom(available, x.amount)) {
        throw new BizError(
          "insufficient",
          pocket === "drawer"
            ? `No hay suficiente efectivo en el cajón: hay ${formatMoney(available)} y el pago es de ${formatMoney(x.amount)}.`
            : `No alcanza el fondo aparte: quedan ${formatMoney(available)} y el pago es de ${formatMoney(x.amount)}.`,
          { available },
        );
      }
    }

    let supplierName = x.supplierName;
    if (x.supplierId !== null) {
      const [sup] = await tx.select({ name: schema.suppliers.name }).from(schema.suppliers).where(eq(schema.suppliers.id, x.supplierId));
      if (!sup) throw new BizError("invalid_supplier", "El proveedor no existe.");
      supplierName = sup.name; // copia histórica
    }

    const [row] = await tx
      .insert(e)
      .values({
        kind: x.kind, category: x.category, description: x.description, amount: x.amount, paidFrom: x.paidFrom,
        sessionId: session?.id ?? null, supplierId: x.supplierId, supplierName, invoiceRef: x.invoiceRef, userId: user.id,
        imageAt: img ? sql`now()` : null,
      })
      .returning();
    if (img) await tx.insert(schema.expenseImages).values({ expenseId: row.id, mime: "image/webp", data: img });
    if (pocket && session) {
      await tx.insert(schema.cashMoves).values({
        sessionId: session.id, type: "expense", amount: x.amount, pocket, expenseId: row.id, userId: user.id,
        note: x.kind === "supplier_payment" ? `${supplierName}: ${x.description}` : x.description,
      });
    }
    const who = x.kind === "supplier_payment" ? ` a ${supplierName}` : "";
    await audit(
      tx, user, "create", "expense", row.id,
      `Registró ${KIND_LABEL[x.kind].toLowerCase()} #${row.id}${who} por ${formatMoney(x.amount)} (${PAID_FROM_LABEL[x.paidFrom].toLowerCase()}): ${x.description}`,
      { ...x, supplierName, sessionId: session?.id ?? null, image: !!img },
    );
    return { id: row.id };
  });
}

/** Aprueba o rechaza un gasto pendiente. Rechazar exige nota y NO revierte el movimiento de caja. */
export async function reviewExpense(user: SessionUser, id: number, decision: "approve" | "reject", note: string | null) {
  if (!can(user.role, "expense.review")) throw new BizError("forbidden", "No tienes permiso para revisar gastos.");
  if (decision !== "approve" && decision !== "reject") throw new BizError("invalid", "Decisión no válida.");
  if (!validReviewNote(decision, note)) {
    throw new BizError("invalid_note", decision === "reject"
      ? `Escribe el motivo del rechazo (${REVIEW_NOTE_MIN} a ${REVIEW_NOTE_MAX} caracteres).`
      : `La nota admite hasta ${REVIEW_NOTE_MAX} caracteres.`);
  }
  const n = (note ?? "").trim().replace(/\s+/g, " ") || null;
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(e).where(eq(e.id, id)).for("update");
    if (!row) throw new BizError("no_existe", "El gasto no existe.");
    if (row.status !== "pending") throw new BizError("already_reviewed", "Ese gasto ya fue revisado.");
    const status: ExpenseStatus = decision === "approve" ? "approved" : "rejected";
    await tx.update(e).set({ status, reviewedBy: user.id, reviewedAt: sql`now()`, reviewNote: n }).where(eq(e.id, id));
    await audit(
      tx, user, decision, "expense", id,
      `${decision === "approve" ? "Aprobó" : "Rechazó"} ${KIND_LABEL[row.kind].toLowerCase()} #${id} de ${formatMoney(row.amount)}${n ? `: ${n}` : ""}`,
      { status, note: n, amount: row.amount, paidFrom: row.paidFrom, registeredBy: row.userId },
    );
    return { status };
  });
}

export type ExpenseRow = Awaited<ReturnType<typeof listExpenses>>[number];

export async function listExpenses(user: SessionUser, opts: { status?: ExpenseStatus | null; sessionId?: number; limit?: number } = {}) {
  const reviewer = alias(schema.users, "reviewer");
  const rows = await db
    .select({ x: e, userName: schema.users.name, reviewerName: reviewer.name })
    .from(e)
    .innerJoin(schema.users, eq(schema.users.id, e.userId))
    .leftJoin(reviewer, eq(reviewer.id, e.reviewedBy))
    .where(and(scopeOf(user), opts.status ? eq(e.status, opts.status) : undefined, opts.sessionId ? eq(e.sessionId, opts.sessionId) : undefined))
    .orderBy(desc(e.id))
    .limit(opts.limit ?? 300);
  return rows.map(({ x, userName, reviewerName }) => ({
    id: x.id, kind: x.kind, category: x.category, description: x.description, amount: x.amount, paidFrom: x.paidFrom,
    sessionId: x.sessionId, supplierName: x.supplierName, invoiceRef: x.invoiceRef, status: x.status,
    userName, reviewerName, reviewNote: x.reviewNote, reviewedAt: x.reviewedAt?.toISOString() ?? null,
    createdAt: x.createdAt.toISOString(), imageUrl: expenseImageUrl(x.id, x.imageAt),
  }));
}

/** Conteo por estado (con el mismo alcance del usuario). */
export async function expenseCounts(user: SessionUser) {
  const rows = await db.select({ status: e.status, n: count(), total: sql<string>`coalesce(sum(${e.amount}),0)` }).from(e).where(scopeOf(user)).groupBy(e.status);
  const by = (s: ExpenseStatus) => rows.find((r) => r.status === s);
  return Object.fromEntries((["pending", "approved", "rejected"] as const).map((s) => [s, { count: Number(by(s)?.n ?? 0), total: Number(by(s)?.total ?? 0) }])) as Record<ExpenseStatus, { count: number; total: number }>;
}

/** Pendientes por aprobar (para el distintivo del menú). */
export async function pendingExpenseCount() {
  const [r] = await db.select({ n: count() }).from(e).where(eq(e.status, "pending"));
  return Number(r?.n ?? 0);
}

/** Soporte de un gasto, solo si el usuario puede verlo (el cajero, solo los suyos). */
export async function readExpenseImage(user: SessionUser, id: number) {
  const [img] = await db
    .select({ mime: schema.expenseImages.mime, data: schema.expenseImages.data })
    .from(schema.expenseImages)
    .innerJoin(e, eq(e.id, schema.expenseImages.expenseId))
    .where(and(eq(schema.expenseImages.expenseId, id), scopeOf(user)));
  return img ?? null;
}

/** Proveedores para el selector del pago. */
export async function supplierOptions() {
  return db.select({ id: schema.suppliers.id, name: schema.suppliers.name, company: schema.suppliers.company }).from(schema.suppliers).where(eq(schema.suppliers.active, true)).orderBy(schema.suppliers.name);
}

/** Lo que el formulario necesita saber del turno del usuario: si hay turno, fondo aparte y disponible por bolsillo. */
export async function cashContextOf(userId: number) {
  const s = await openSessionOf(userId);
  if (!s) return { sessionId: null, hasFund: false, drawer: 0, fund: 0 };
  const moves = await sessionMoves(s.id);
  return {
    sessionId: s.id,
    hasFund: s.fundOpening > 0 || moves.some((m) => m.pocket === "fund"),
    drawer: expectedCash(moves, "drawer"),
    fund: expectedCash(moves, "fund"),
  };
}
