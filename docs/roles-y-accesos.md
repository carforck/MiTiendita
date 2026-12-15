# Roles y accesos — MiTiendita

Fuente de verdad en código: `web/src/domain/permissions.ts` (permisos por rol).
Cada pantalla valida el permiso en el servidor (`requirePage`) y cada acción también (`requireAction`):
ocultar un botón no basta, una URL directa o un POST directo también se bloquean.

Usuarios de prueba (solo local, creados por `npm run db:seed`):

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@mitiendita.local | admin123 |
| Cajero | cajero@mitiendita.local | cajero123 |
| Comprador | compras@mitiendita.local | compras123 |

## Pantallas

| Pantalla | Administrador | Cajero | Comprador |
|---|---|---|---|
| Resumen `/` (KPIs, margen, métodos, stock bajo, cajas abiertas) | ✅ de toda la tienda | ↪ lo manda a Vender | ↪ lo manda a Productos |
| Vender `/pos` | ✅ | ✅ (pantalla de inicio) | ❌ |
| Caja `/caja`: su propio turno | ✅ | ✅ | ❌ |
| Caja `/caja`: turnos y arqueos de **todos** | ✅ | ❌ solo los suyos | ❌ |
| Ventas `/ventas` | ✅ todas | ✅ **solo las suyas** (también por URL) | ❌ |
| Detalle de venta: costo y margen | ✅ | ❌ (ve precio, IVA y neto) | ❌ |
| Productos `/productos` (precio, costo, margen, stock) | ✅ | ❌ | ✅ |
| Productos: foto (tomar o subir) y categorías | ✅ | ❌ | ✅ |
| Compras y proveedores `/compras` | ✅ todas | ❌ | ✅ todas |
| Clientes `/clientes` (ficha e historial) | ✅ todo el historial | ✅ solo sus ventas al cliente | ❌ |
| Clientes · Fiado en la ficha (saldo, cupo, movimientos) | ✅ | ✅ (ve el saldo y los movimientos de toda la tienda, para poder cobrar) | ❌ |
| Clientes · «Por cobrar» `/clientes?f=por-cobrar` | ✅ | ✅ | ❌ |
| Kardex `/inventario` | ✅ | ❌ | ✅ |
| Auditoría `/auditoria` | ✅ | ❌ | ❌ |
| Usuarios `/usuarios` | ✅ | ❌ | ❌ |
| Métodos de pago `/metodos-pago` | ✅ | ❌ | ❌ |

## Acciones

| Acción | Permiso | Admin | Cajero | Comprador |
|---|---|---|---|---|
| Cobrar una venta (requiere caja abierta) | `sale.create` | ✅ | ✅ | ❌ |
| Aplicar descuentos | `sale.discount` | ✅ | ❌ | ❌ |
| Anular una venta | `sale.void` | ✅ | ❌ | ❌ |
| Registrar devolución | `return.create` | ✅ | ❌ | ❌ |
| Abrir/cerrar turno, entradas y salidas de efectivo | `cash.operate` | ✅ | ✅ | ❌ |
| Ver turnos y arqueos de todos | `cash.audit` | ✅ | ❌ | ❌ |
| Ajustar stock (con motivo, queda en kardex) | `stock.adjust` | ✅ | ❌ | ✅ |
| Gestionar productos | `product.manage` | ✅ | ❌ | ✅ |
| Cambiar precios | `product.price` | ✅ | ❌ | ❌ |
| Registrar compras (suben stock y actualizan el costo) | `purchase.manage` | ✅ | ❌ | ✅ |
| Ver reportes | `report.view` | ✅ | ❌ | ❌ |
| Ver auditoría | `audit.view` | ✅ | ❌ | ❌ |
| Gestionar usuarios (siempre queda al menos un admin activo) | `user.manage` | ✅ | ❌ | ❌ |
| Configurar métodos de pago y sus canales | `settings.manage` | ✅ | ❌ | ❌ |
| Vender a fiado (dentro del cupo del cliente) | `credit.sell` | ✅ | ✅ | ❌ |
| Registrar abonos de fiado y cobrar por WhatsApp | `credit.collect` | ✅ | ✅ | ❌ |
| Activar el fiado de un cliente y cambiar su cupo | `credit.manage` | ✅ | ❌ | ❌ |

## Diferencias frente al sistema PHP original (por la auditoría)

- El vendedor ya **no puede borrar** sus ventas. Solo el admin las **anula**, con motivo, y se repone el stock y se registra la salida de caja.
- El vendedor ya **no hace devoluciones** solo: queda en manos del admin (hallazgo #6, riesgo de devolver y quedarse el efectivo).
- El cajero **no ve costos ni márgenes**.
- El comprador **no cambia precios de venta** (solo el admin). Si crea un producto, nace **inactivo y sin precio** hasta que el admin le pone precio y lo activa.
- Las compras registradas **no se editan ni se borran**; una factura no se puede registrar dos veces para el mismo proveedor.

Para revisar: ¿alguna de estas restricciones es demasiado estricta para la operación real de la tienda?

## Eliminar y desactivar

Productos, categorías, proveedores, clientes, usuarios y métodos de pago tienen **Eliminar** y **Desactivar / Reactivar**.

- **Eliminar** borra de verdad solo si el registro nunca se usó. Si tiene historial (ventas, compras, pagos, movimientos…), la app muestra cuántos y ofrece **Desactivar**.
- **Desactivado** deja de aparecer al vender, comprar y en los selectores; el historial se conserva y se puede reactivar.
- Quién puede hacerlo: productos y categorías → `product.manage`; proveedores → `purchase.manage`; clientes → solo admin (el cajero crea y edita, no borra); usuarios → `user.manage`; métodos de pago → `settings.manage`.
- Reglas fijas: el efectivo no se elimina ni desactiva (es el único que da vuelto); debe quedar al menos un método activo y al menos un admin activo; nadie se elimina a sí mismo.
- Todo queda en Auditoría (eliminar guarda una copia del registro, sin contraseñas).

## Fiado (venta a crédito)

- **Por defecto nadie tiene fiado.** El admin lo activa en *Clientes → ficha → Editar*: interruptor **«Puede fiar»** y **cupo máximo** (lo máximo que puede deber). Desactivarlo no borra la deuda: los abonos se siguen recibiendo.
- **Cobrar a fiado** (cajero y admin): en el cobro aparece **Fiado** como una opción más. Exige cliente elegido con fiado activo y muestra lo que debe, el cupo y lo disponible. Se combina con otros métodos (p. ej. $10.000 en efectivo y el resto fiado). El servidor vuelve a validar el cupo con la fila del cliente bloqueada; si lo pasa, rechaza la venta con un mensaje que dice cuánto puede fiar todavía.
- **El fiado es venta, pero no es dinero**: no entra al efectivo esperado ni a «Cobrado por método». En el Reporte X/Z sale como **«Vendido a fiado»**.
- **Abonos** (cajero y admin): botón **«Registrar abono»** en la ficha, con monto (nunca más que el saldo) y método. En **efectivo exige turno abierto** y entra al cajón de quien lo registra (Reporte X/Z: **«+ Abonos de fiado»**). Con datáfono o transferencia no toca el cajón.
- **Anular o devolver** una venta fiada rebaja el saldo del cliente en lo que aún deba de esa venta; si ya lo había abonado, ese dinero se le devuelve (efectivo en la anulación, el método elegido en la devolución).
- **Cobrar por WhatsApp**: abre WhatsApp con un mensaje amable con el nombre de la tienda y el saldo (necesita el celular del cliente).
- **Por cobrar**: lista de quienes deben, por saldo, con la antigüedad de la deuda más vieja. En el Inicio del admin aparece **«Por cobrar: $X en N clientes»**.
- **Auditoría**: venta fiada, abono, cambio de cupo o activación, y la rebaja por anulación/devolución quedan registrados.
