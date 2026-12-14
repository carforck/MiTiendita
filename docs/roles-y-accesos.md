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
