import { sql } from "drizzle-orm";
import { bigint, boolean, check, customType, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const money = (name: string) => bigint(name, { mode: "number" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const roleEnum = pgEnum("role", ["admin", "cajero", "comprador"]);
export const methodKindEnum = pgEnum("method_kind", ["cash", "other"]);
export const saleStatusEnum = pgEnum("sale_status", ["completed", "voided"]);
export const stockMoveEnum = pgEnum("stock_move_type", ["sale", "sale_void", "return", "purchase", "adjust_in", "adjust_out", "initial"]);
export const cashMoveEnum = pgEnum("cash_move_type", ["opening", "sale", "refund", "void", "cash_in", "cash_out", "expense", "credit_payment"]);
/** Libro del fiado: venta fiada suma; abono, anulación y devolución restan. */
export const creditMoveEnum = pgEnum("credit_move_type", ["sale", "payment", "void", "return"]);
export const expenseKindEnum = pgEnum("expense_kind", ["expense", "supplier_payment"]);
export const expenseStatusEnum = pgEnum("expense_status", ["pending", "approved", "rejected"]);
export const paidFromEnum = pgEnum("paid_from", ["drawer", "fund", "other"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  pinHash: text("pin_hash"), // PIN de 4–6 dígitos (bcrypt) para quitar la pausa de caja; null = usa la contraseña
  role: roleEnum("role").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 del token de la cookie
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  icon: text("icon").notNull().default("package"),
  color: text("color").notNull().default("blue"),
  active: boolean("active").notNull().default(true),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    icon: text("icon"), // si es null se usa el de la categoría
    categoryId: integer("category_id").notNull().references(() => categories.id),
    price: money("price").notNull(), // IVA incluido
    cost: money("cost").notNull(),
    taxRate: integer("tax_rate").notNull().default(0),
    stock: integer("stock").notNull().default(0),
    minStock: integer("min_stock").notNull().default(0),
    active: boolean("active").notNull().default(true),
    imageAt: timestamp("image_at", { withTimezone: true }), // fecha de la foto; también versiona su URL
    // Cómo lo pide la gente ("pan", "pola"): el Ayudante los usa para encontrarlo. Los edita el admin.
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [check("stock_non_negative", sql`${t.stock} >= 0`), check("price_non_negative", sql`${t.price} >= 0 and ${t.cost} >= 0`)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Foto de referencia del producto (WebP ya reducida). Vive en la BD para no depender de un disco. */
export const productImages = pgTable("product_images", {
  productId: integer("product_id").primaryKey().references(() => products.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  source: text("source"), // "upload" o la tienda de donde vino en datos de prueba
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentMethods = pgTable("payment_methods", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  kind: methodKindEnum("kind").notNull(),
  icon: text("icon").notNull().default("credit-card"),
  active: boolean("active").notNull().default(true),
  channels: text("channels").array(), // p. ej. Transferencia: Nequi, Daviplata, Bancolombia…
  asksReference: boolean("asks_reference").notNull().default(false), // nº de comprobante / aprobación
  // Datos para que el cliente transfiera: llave Bre-B o nº de cuenta, titular y QR (imagen en payment_method_qr)
  payKey: text("pay_key"),
  payHolder: text("pay_holder"),
  qrAt: timestamp("qr_at", { withTimezone: true }), // fecha del QR; también versiona su URL
});

/** QR de cobro del método (WebP reducida) que el dueño sube; se muestra al cliente al cobrar. */
export const paymentMethodQr = pgTable("payment_method_qr", {
  methodId: integer("method_id").primaryKey().references(() => paymentMethods.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  docId: text("doc_id").unique(),
  phone: text("phone"),
  email: text("email"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  // Fiado: por defecto el cliente no tiene. El saldo es caché del libro customer_credit_moves y solo se
  // escribe con la fila del cliente bloqueada (FOR UPDATE), en la misma transacción que el movimiento.
  creditEnabled: boolean("credit_enabled").notNull().default(false),
  creditLimit: money("credit_limit").notNull().default(0),
  creditBalance: money("credit_balance").notNull().default(0),
}, (t) => [
  check("credit_limit_non_negative", sql`${t.creditLimit} >= 0`),
  check("credit_balance_non_negative", sql`${t.creditBalance} >= 0`),
]);

/**
 * Libro del fiado (solo inserción). `amount` siempre positivo; el tipo define el signo.
 * `balanceAfter` = saldo del cliente después del movimiento (el último coincide con customers.credit_balance).
 */
export const customerCreditMoves = pgTable(
  "customer_credit_moves",
  {
    id: serial("id").primaryKey(),
    customerId: integer("customer_id").notNull().references(() => customers.id),
    type: creditMoveEnum("type").notNull(),
    amount: money("amount").notNull(),
    balanceAfter: money("balance_after").notNull(),
    saleId: integer("sale_id").references(() => sales.id),
    returnId: integer("return_id").references(() => saleReturns.id),
    methodId: integer("method_id").references(() => paymentMethods.id), // abono: con qué pagó
    channel: text("channel"),
    reference: text("reference"),
    cashSessionId: integer("cash_session_id").references(() => cashSessions.id),
    note: text("note"),
    userId: integer("user_id").notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("credit_move_amount_positive", sql`${t.amount} > 0`),
    check("credit_move_balance_non_negative", sql`${t.balanceAfter} >= 0`),
    index("credit_moves_customer_idx").on(t.customerId, t.id),
    index("credit_moves_session_idx").on(t.cashSessionId),
  ],
);

export const cashSessions = pgTable(
  "cash_sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    openingAmount: money("opening_amount").notNull(),
    expected: money("expected"),
    counted: money("counted"),
    difference: money("difference"),
    notes: text("notes"),
    // "Fondo aparte" para pagar proveedores: se entrega al abrir y se cuenta por separado al cerrar
    fundOpening: money("fund_opening").notNull().default(0),
    fundExpected: money("fund_expected"),
    fundCounted: money("fund_counted"),
    fundDifference: money("fund_difference"),
    // Cierre ciego: piezas contadas por denominación ({ "5000000": 3, … }, clave en centavos), justificación y quién cerró
    countedDetail: jsonb("counted_detail").$type<Record<string, number>>(),
    justification: text("justification"),
    closedBy: integer("closed_by").references(() => users.id),
  },
  // un solo turno abierto por usuario
  (t) => [uniqueIndex("one_open_session_per_user").on(t.userId).where(sql`${t.closedAt} is null`)],
);

export const sales = pgTable(
  "sales",
  {
    id: serial("id").primaryKey(),
    checkoutId: uuid("checkout_id").notNull().unique(), // idempotencia (R16)
    userId: integer("user_id").notNull().references(() => users.id),
    customerId: integer("customer_id").references(() => customers.id),
    customerName: text("customer_name").notNull().default("Consumidor final"), // copia histórica
    cashSessionId: integer("cash_session_id").references(() => cashSessions.id),
    status: saleStatusEnum("status").notNull().default("completed"),
    subtotal: money("subtotal").notNull(),
    discount: money("discount").notNull(),
    tax: money("tax").notNull(),
    total: money("total").notNull(),
    cost: money("cost").notNull(),
    change: money("change").notNull(),
    // Parte del total que quedó fiada (no es dinero recibido: no va a sale_payments ni a la caja)
    creditAmount: money("credit_amount").notNull().default(0),
    createdAt: createdAt(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: integer("voided_by").references(() => users.id),
    voidReason: text("void_reason"),
  },
  (t) => [index("sales_created_idx").on(t.createdAt), index("sales_user_idx").on(t.userId)],
);

export const saleLines = pgTable("sale_lines", {
  id: serial("id").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id),
  productId: integer("product_id").references(() => products.id), // null = venta rápida por monto (no mueve stock)
  categoryId: integer("category_id").references(() => categories.id), // categoría opcional de la venta rápida
  name: text("name").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: money("unit_price").notNull(),
  unitCost: money("unit_cost").notNull(),
  taxRate: integer("tax_rate").notNull(),
  discount: money("discount").notNull(),
  net: money("net").notNull(),
  tax: money("tax").notNull(),
  returnedQty: integer("returned_qty").notNull().default(0),
  returnedAmount: money("returned_amount").notNull().default(0),
});

export const salePayments = pgTable("sale_payments", {
  id: serial("id").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id),
  methodId: integer("method_id").notNull().references(() => paymentMethods.id),
  tendered: money("tendered").notNull(),
  applied: money("applied").notNull(),
  channel: text("channel"), // por dónde llegó la transferencia (Nequi, Daviplata…)
  reference: text("reference"), // comprobante de la transferencia o aprobación del datáfono
});

export const saleReturns = pgTable("sale_returns", {
  id: serial("id").primaryKey(),
  token: uuid("token").notNull().unique(), // idempotencia (R18)
  saleId: integer("sale_id").notNull().references(() => sales.id),
  userId: integer("user_id").notNull().references(() => users.id),
  reason: text("reason").notNull(),
  total: money("total").notNull(),
  refundMethodId: integer("refund_method_id").notNull().references(() => paymentMethods.id),
  // Parte de `total` que se rebajó del fiado del cliente en vez de reembolsarse (lo reembolsado es total − creditAmount)
  creditAmount: money("credit_amount").notNull().default(0),
  cashSessionId: integer("cash_session_id").references(() => cashSessions.id),
  createdAt: createdAt(),
});

export const saleReturnItems = pgTable("sale_return_items", {
  id: serial("id").primaryKey(),
  returnId: integer("return_id").notNull().references(() => saleReturns.id),
  saleLineId: integer("sale_line_id").notNull().references(() => saleLines.id),
  productId: integer("product_id").references(() => products.id), // null si la línea fue venta rápida
  quantity: integer("quantity").notNull(),
  amount: money("amount").notNull(),
});

export const cashMoves = pgTable("cash_moves", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().references(() => cashSessions.id),
  type: cashMoveEnum("type").notNull(),
  amount: money("amount").notNull(),
  saleId: integer("sale_id").references(() => sales.id),
  returnId: integer("return_id").references(() => saleReturns.id),
  note: text("note"),
  userId: integer("user_id").notNull().references(() => users.id),
  createdAt: createdAt(),
  // Bolsillo del efectivo: el cajón o el fondo aparte para proveedores (los movimientos viejos son del cajón)
  pocket: text("pocket", { enum: ["drawer", "fund"] }).notNull().default("drawer"),
  expenseId: integer("expense_id").references(() => expenses.id),
});

/**
 * Gastos y pagos a proveedores hechos desde el mostrador. Quedan pendientes hasta que el admin los revise;
 * si se rechazan, el movimiento de caja NO se revierte (el dinero ya salió): queda "a revisar".
 */
export const expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    kind: expenseKindEnum("kind").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    amount: money("amount").notNull(),
    paidFrom: paidFromEnum("paid_from").notNull(),
    sessionId: integer("session_id").references(() => cashSessions.id),
    supplierId: integer("supplier_id").references(() => suppliers.id),
    supplierName: text("supplier_name"), // copia histórica, o nombre libre si no está en la tabla
    invoiceRef: text("invoice_ref"),
    userId: integer("user_id").notNull().references(() => users.id),
    status: expenseStatusEnum("status").notNull().default("pending"),
    reviewedBy: integer("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    imageAt: timestamp("image_at", { withTimezone: true }), // fecha del soporte; también versiona su URL
    createdAt: createdAt(),
  },
  (t) => [
    check("expense_amount_positive", sql`${t.amount} > 0`),
    index("expenses_created_idx").on(t.createdAt),
    index("expenses_status_idx").on(t.status),
    index("expenses_session_idx").on(t.sessionId),
  ],
);

/** Soporte (foto de la factura o recibo) del gasto, WebP reducida. */
export const expenseImages = pgTable("expense_images", {
  expenseId: integer("expense_id").primaryKey().references(() => expenses.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  company: text("company"),
  phone: text("phone"),
  email: text("email"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const purchases = pgTable("purchases", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplier_id").notNull().references(() => suppliers.id),
  userId: integer("user_id").notNull().references(() => users.id),
  invoiceRef: text("invoice_ref").notNull(),
  total: money("total").notNull(),
  createdAt: createdAt(),
});

export const purchaseLines = pgTable("purchase_lines", {
  id: serial("id").primaryKey(),
  purchaseId: integer("purchase_id").notNull().references(() => purchases.id),
  productId: integer("product_id").notNull().references(() => products.id),
  quantity: integer("quantity").notNull(),
  unitCost: money("unit_cost").notNull(),
});

/** Kardex: solo inserción. Toda escritura de products.stock deja una fila aquí en la misma transacción. */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull().references(() => products.id),
    type: stockMoveEnum("type").notNull(),
    delta: integer("delta").notNull(),
    before: integer("before").notNull(),
    after: integer("after").notNull(),
    refType: text("ref_type"),
    refId: integer("ref_id"),
    reason: text("reason"),
    userId: integer("user_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("stock_mov_product_idx").on(t.productId, t.createdAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    userName: text("user_name").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: integer("entity_id"),
    summary: text("summary").notNull(),
    data: jsonb("data"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_entity_idx").on(t.entity, t.entityId)],
);

/**
 * Factura compartida por WhatsApp: la imagen (PNG del ticket) que se ve al abrir el enlace /f/<token>.
 * El token es un UUID aleatorio: el enlace es público pero imposible de adivinar.
 */
export const invoiceShares = pgTable("invoice_shares", {
  token: uuid("token").primaryKey(),
  saleId: integer("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => users.id),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

/**
 * Bitácora del Ayudante (métricas del piloto): cada comando escrito o dictado, quién lo resolvió
 * (reglas o IA), cuántos tokens gastó y si el usuario lo confirmó o lo corrigió. No guarda audio.
 */
export const assistantLog = pgTable(
  "assistant_log",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    userName: text("user_name").notNull(),
    context: text("context").notNull(), // "pos" | "inicio"
    text: text("text").notNull(),
    source: text("source").notNull(), // "rules" | "ai" | "off" (IA no activada) | "limit" (tope alcanzado)
    intent: text("intent"), // add, pay, choose, query:ventas, ai:answer…
    tools: text("tools").array(), // herramientas que llamó la IA
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    latencyMs: integer("latency_ms"),
    outcome: text("outcome").notNull().default("pending"), // pending | applied | confirmed | corrected | cancelled | answered | failed
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [index("assistant_log_created_idx").on(t.createdAt), index("assistant_log_source_idx").on(t.source, t.createdAt)],
);
