# Auditoría del flujo de negocio legado (referencia-php)

Fecha: 2026-12-14. Fuente: `referencia-php/app`, `routes/web.php`, `database/schema.sql`, `database/seeder.sql`, `tests/`. Se comprobó en la instancia local (:8080) que el vendedor llega a la confirmación de borrado de su propia venta (`GET /sales/delete/29` → 200). No se ejecutó ningún borrado.

## 1. Mapa de flujos

### Cajero (Vendedor)
| Paso | Regla / archivo:método |
|---|---|
| Abrir POS | `PosReservation::openFor`: una reserva abierta por usuario; su id **es** el `nro_venta`; si hay varias abiertas, deja la más nueva y libera las otras |
| Carrito | `CartItem::addItem` (suma a la línea existente y valida el stock contra el total), `removeItem`, `clearCart`; todo dentro de `withOpenReservation` (bloquea la reserva con FOR UPDATE) |
| Cliente | `SaleController::store`: `id_cliente` es opcional; sin cliente se guarda NULL ("Consumidor final") |
| Cobro mixto | `Sale::storeWithStock`: congela el precio, calcula el total en el servidor, junta los pagos por método, valida y guarda la cabecera, los pagos y el stock en una sola transacción |
| Vuelto | `Sale::storeWithStock` (lo calcula), `SalePayment::vueltoFor` (lo recalcula al consultar). No se guarda en ninguna tabla |
| Cancelar | `SaleController::cancel` → `clearCart` + `PosReservation::release` |
| Devolución | `SaleReturnController::store` → `SaleReturn::register` (con `manage_returns`; el vendedor la tiene) |
| Borrar venta | `SaleController::destroy` → `Sale::destroyWithStock` (con `manage_sales`; **el vendedor la tiene**) |

### Administrador
| Área | Archivo:método |
|---|---|
| Ventas de todos | `SaleController::index/show` con `view_sales_all` |
| Devoluciones | `SaleReturnController::index` (`view_sales` + `view_sales_all`) |
| Compras | `PurchaseController::*` → `Purchase::storeWithStock/updateWithStock/destroyWithStock` |
| Ajustes | `InventoryController::storeAdjustment` → `StockAdjustment::register` |
| Reportes | `ReportController::*` → `Report::*`; exportes registrados en `dispatchExport` |
| Auditoría | `ActivityLogController` → `ActivityLog::search/kpis` |
| Cierre de caja | **No existe** |

## 2. Catálogo de reglas (casos de test)

**Dinero**
- R01 Todo monto se pasa a céntimos (int) antes de comparar. Si hay 3 o más decimales, se redondea mitad hacia arriba según el tercer dígito. Un valor negativo o no numérico da `null`, que es inválido (`Money::toCents`).
- R02 Total = Σ(cantidad × precio_venta vigente al cobrar), calculado en el servidor. El total que llega en el POST se ignora (`Sale::storeWithStock`).
- R03 Si el total es 0 → `total_cero`. Si pasa de 99.999.999,99 → `total_excede`.
- R04 Si no hay ningún método de pago activo → `sin_metodos`. Una línea con un método inexistente o inactivo, o con un monto ≤ 0 → `invalid_payment`.
- R05 Las líneas del mismo método se suman en una sola (UNIQUE `id_venta, id_metodo_pago`).
- R06 Si Σpagos < total → `faltante`, y se informa cuánto falta.
- R07 Si Σpagos > total y no hay pago en efectivo → `exceso_sin_efectivo`. Si el vuelto supera el efectivo recibido → `vuelto_excede_efectivo`.
- R08 Vuelto = Σpagos − total. `tb_pagos.monto` guarda lo **entregado** por el cliente, no lo que queda en caja.
- R09 Monto de una devolución = min(Σ cantidad × precio_promedio_línea, total_pagado − devuelto_previo), con piso 0 (`SaleReturn::register`).

**Stock**
- R10 Solo escriben `stock` estos cuatro archivos: `Sale`, `SaleReturn`, `Purchase` y `StockAdjustment` (lo verifica `tests/Unit/StockWritesAuditTest`). Un producto nuevo nace con stock 0 y el stock inicial entra como ajuste (`Product::createProduct`).
- R11 Una venta descuenta stock con `stock >= cantidad`. Si alguna línea no alcanza, se hace rollback de toda la venta (`generic`).
- R12 Al agregar al carrito, si `stock < en_carrito + cantidad` → error `stock`. El carrito no reserva stock.
- R13 Ajustes, edición de compras y borrado de compras usan `stock + delta >= 0`. Si no se cumple, se rechaza y se informa el stock disponible.
- R14 Una devolución repone stock sin tope y solo por lo pendiente (vendido − devuelto). Pedir más de lo pendiente → `conflict`.
- R15 Borrar una venta repone todo su stock y está prohibido si la venta tiene devoluciones (`has_returns`).

**Idempotencia y concurrencia**
- R16 Si el mismo usuario reenvía un `nro_venta` ya cobrado → se devuelve la venta original (`replayed`) sin tocar stock. Si lo reenvía otro usuario → `forbidden`. Si choca con la clave UNIQUE → se trata como reenvío.
- R17 Solo se puede cobrar una reserva abierta y propia, y se libera en la misma transacción del cobro.
- R18 Cada devolución lleva un token de formulario de 32 hex (UNIQUE). Si se reenvía → `replayed`.
- R19 Cada ajuste lleva un token de un solo uso (`Auth::consumeFormToken`).
- R20 Borrar una venta o compra que ya no existe → ok, con `already`.

**Alcance por dueño**
- R21 Sin `view_sales_all`, el usuario solo ve, muestra, factura, borra y devuelve sus propias ventas (`SaleController`, `SaleReturnController::checkSaleScope`).
- R22 Sin `view_purchases_all`, el usuario solo ve, edita y borra sus propias compras.
- R23 En reportes y dashboard, el alcance depende de `*_all` (`ReportController::scopeUserId`). El margen solo se calcula si los dos alcances coinciden.
- R24 Las líneas de un carrito ajeno → `forbidden`; no se revela si el número existe (`CartItem::rejectionReason`).

**Validaciones**
- R25 Compra: `nro_compra` único, fecha no futura, comprobante de 3 caracteres o más, 0 < precio ≤ 9.999.999,99, cantidad entera entre 1 y 1.000.000 (`Purchase::validateData`).
- R26 Devolución: motivo de 10 a 255 caracteres. Ajuste: motivo obligatorio de hasta 255 caracteres y cantidad ≥ 1.

## 3. Hallazgos

| # | Hallazgo (verificado) | Sev. | Sistema nuevo |
|---|---|---|---|
| H1 | El **vendedor puede borrar sus propias ventas** (`manage_sales` cubre `/sales/delete`). El borrado es físico: `DELETE tb_ventas` + `tb_carrito`, y `tb_pagos` se borra en cascada. Comprobado vía HTTP. | Alta | Sin DELETE. Solo **anular** (estado + motivo + usuario), y solo el admin o con su PIN. La anulación genera movimientos inversos |
| H2 | **No hay kardex.** Ventas, compras y devoluciones cambian `stock` sin dejar movimiento. Solo los ajustes guardan stock anterior y posterior. El borrado de una venta queda solo en el activity log. | Alta | Tabla `stock_movements` append-only (tipo, ref, delta, saldo) en la misma transacción. `stock` = cache verificable |
| H3 | El activity log de cobro, borrado de venta y compras se escribe **después del commit**, y `ActivityLog::record` **ignora los errores**. Puede quedar una venta sin registro. | Alta | Escribir la auditoría dentro de la transacción. Si falla, se aborta |
| H4 | **No hay caja, turno ni arqueo.** `tb_pagos` guarda lo entregado (incluye el vuelto). Las devoluciones no indican método ni salida de caja. No hay reporte por método de pago. | Alta | `cash_sessions` (apertura, cierre, esperado vs contado). Pago con `amount_tendered` y `amount_applied`. Reembolso con método |
| H5 | **El costo no se congela en la venta** (`tb_carrito` no tiene costo). La compra **no actualiza** `tb_almacen.precio_compra`. El "margen" de reportes es ventas − compras del periodo (flujo de caja, no margen bruto). El valor del inventario se calcula a costo actual. | Alta | `sale_items.unit_cost` congelado (último costo o promedio ponderado actualizado por la compra). Margen = Σ(precio − costo) |
| H6 | **El vendedor hace devoluciones sin aprobación ni límite de tiempo** sobre sus ventas, y el reembolso no queda ligado a la caja. Riesgo de fraude (vender, devolver, quedarse el efectivo). | Alta | La devolución requiere admin (o PIN supervisor) y ventana configurable. Sale de la caja abierta |
| H7 | **Una compra = un producto** (`nro_compra` UNIQUE con `id_producto` en la cabecera). Una factura con N ítems necesita N números distintos. | Media | `purchases` (cabecera, proveedor, comprobante) + `purchase_items` |
| H8 | Las compras se **editan libremente**: producto, cantidad, precio y fecha (`updateWithStock`). Sin estado ni bloqueo por período, se reescribe la historia de costos. | Media | Compra confirmada inmutable. Corrección = nota o ajuste inverso con motivo |
| H9 | El precio se congela **al cobrar**, no al agregar al carrito. Si el precio cambia mientras hay un carrito abierto, el cajero ve un total que el servidor no cobra (aparece `faltante` o el vuelto cambia). | Media | Congelar el precio en la línea al agregarla y mostrar el aviso si cambia |
| H10 | Si falta stock al cobrar, el error es `generic` ("Error al registrar"). No dice qué producto. | Baja | Error tipado `insufficient_stock{product, available}` |
| H11 | `Money::toCents("1,000")` = 1,00, porque la coma se toma como decimal. Hoy se rechaza por `faltante`, pero puede confundir. | Baja | Entrada en céntimos o formato de locale estricto (Zod) |
| H12 | **Sin descuentos, impuestos ni redondeo de caja.** `computeInvoiceTotals` arrastra un "ajuste" para ventas históricas. | Media | `discount_cents` por línea y total con permiso, y el impuesto como campo (aunque sea 0) |
| H13 | El **comprador** tiene `manage_products`: puede cambiar `precio_venta` (queda en log, sin aprobación). | Media | Cambiar el precio de venta solo como admin (`products.price`) |
| H14 | La devolución usa el **precio promedio** del producto en la venta (ROUND 2 decimales), lo que puede diferir del cobrado. Se corrige con tope pero se pierde exactitud. | Baja | Devolver por `sale_item_id`, no por producto |
| H15 | No hay CHECK `stock >= 0` en la BD. Solo lo protegen los WHERE. | Media | `CHECK (stock >= 0)` en Postgres + kardex |
| H16 | No hay snapshot del cliente ni del vendedor en la venta (el FK queda en SET NULL o NO ACTION). Los clientes exigen NIT, email y celular únicos y no nulos, lo que frena el alta rápida en el POS. | Baja | Snapshot nombre/NIT en la venta. Datos opcionales del cliente |
| H17 | Lo bueno, para conservar: totales en el servidor, céntimos, idempotencia del cobro y la devolución, bloqueos FOR UPDATE, la regla de que el vuelto sale del efectivo, los tests de escritura de stock y la reserva de número por usuario. | — | Portar como tests (R01–R26) |

## 4. Permisos

**Existentes (27):** `is_superadmin, view_dashboard, manage_users, manage_roles, view_categories, manage_categories, view_suppliers, manage_suppliers, view_clients, manage_clients, view_products, manage_products, view_purchases, manage_purchases, view_sales, manage_sales, view_sales_all, view_purchases_all, view_reports, view_sales_report, view_purchases_report, view_top_products_report, view_clients_report, view_activity_log, manage_inventory, manage_returns, manage_payment_methods`.

Seeder: Administrador = todos. Vendedor = `view_dashboard, view_categories, view_clients, manage_clients, view_products, view_sales, manage_sales, manage_returns`. Comprador = `view_dashboard, view/manage_categories, view/manage_suppliers, view/manage_products, view/manage_purchases`.

**Problema:** `manage_sales` mezcla cobrar con borrar ventas, y `manage_products` mezcla el catálogo con los precios.

**Propuesta (permisos fijos en el código, roles como conjuntos):**

| Permiso | admin | cajero | comprador |
|---|:-:|:-:|:-:|
| `sale.create` (POS, cobrar) | ✓ | ✓ | |
| `sale.read.own` | ✓ | ✓ | |
| `sale.read.all` | ✓ | | |
| `sale.void` (anular) | ✓ | | |
| `return.create` (requiere `return.approve` o PIN) | ✓ | ✓* | |
| `return.approve` | ✓ | | |
| `cash.open_close` (turno propio) | ✓ | ✓ | |
| `cash.audit` (todos los arqueos) | ✓ | | |
| `client.create` | ✓ | ✓ | |
| `product.read` | ✓ | ✓ | ✓ |
| `product.manage` (catálogo, sin precio) | ✓ | | ✓ |
| `product.price` | ✓ | | |
| `purchase.create` / `purchase.read` | ✓ | | ✓ |
| `stock.adjust` | ✓ | | |
| `report.view` | ✓ | | |
| `audit.view` | ✓ | | |
| `admin.users_settings` (usuarios, métodos de pago, categorías, proveedores) | ✓ | | (proveedores) |

\* Si se habilita: solo dentro de la ventana y sobre las ventas de su turno abierto.
