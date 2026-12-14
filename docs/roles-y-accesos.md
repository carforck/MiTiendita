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

## Diferencias frente al sistema PHP original (por la auditoría)

- El vendedor ya **no puede borrar** sus ventas. Solo el admin las **anula**, con motivo, y se repone el stock y se registra la salida de caja.
- El vendedor ya **no hace devoluciones** solo: queda en manos del admin (hallazgo #6, riesgo de devolver y quedarse el efectivo).
- El cajero **no ve costos ni márgenes**.
- El comprador **no cambia precios de venta** (solo el admin). Si crea un producto, nace **inactivo y sin precio** hasta que el admin le pone precio y lo activa.
- Las compras registradas **no se editan ni se borran**; una factura no se puede registrar dos veces para el mismo proveedor.

Para revisar: ¿alguna de estas restricciones es demasiado estricta para la operación real de la tienda?
