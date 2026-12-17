# Compras

La mercancía que llega de los proveedores: cada factura o remisión registrada sube el stock y actualiza el costo.

## Para qué sirve

Sirve para que el inventario y los costos estén al día. Cada compra suma las unidades al stock de cada producto, deja su costo como el costo actual (para calcular bien el margen) y queda en el kardex. También guarda la lista de **proveedores** con sus datos de contacto.

## Cómo hacerlo

### Registrar una compra

1. Entra a **Compras** y toca **Nueva compra**.
2. Elige el **proveedor**. Si no existe, toca **Crear proveedor nuevo**.
3. Escribe el número de la **factura o remisión** (mínimo 3 caracteres).
4. Busca cada producto por nombre, código o categoría y toca **Agregar producto**. Si ya está en la compra, se suma una unidad a su línea.
5. En cada línea escribe las **unidades** y el **costo unitario**. La app te muestra el costo anterior y si sube, baja o queda igual.
6. Revisa el **Resumen** con el total y toca **Registrar compra**.

### Ver una compra

Toca una compra de la lista para ver el proveedor, la factura, quién la registró y cada producto con su costo anterior y el nuevo.

### Manejar proveedores

1. En Compras toca **Proveedores**.
2. Toca **Nuevo proveedor** o uno existente para editarlo. Solo el nombre es obligatorio; empresa, teléfono y correo son opcionales.
3. Un proveedor con compras no se borra: se **desactiva** y deja de aparecer al comprar.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Comprador | Registrar compras, ver todas las compras y manejar proveedores. |
| Administrador | Lo mismo que el comprador. |
| Cajero | No entra a Compras. Los pagos a proveedores desde la caja van en [Gastos](gastos.md). |

## Atajos

- En el buscador de **Agregar producto**, `Enter` agrega el primer resultado. Por eso también sirve la pistola lectora: escanea el código y el producto entra a la compra.
- En cada línea usa **+** y **−** para sumar o restar unidades.

## Preguntas frecuentes

### Me equivoqué en una compra. ¿Cómo la corrijo?

Las compras no se editan ni se borran. Si la cantidad estuvo mal, corrígela con un **ajuste de stock** en Productos indicando el motivo. El costo se corrige con la siguiente compra.

### Dice que la factura ya está registrada

Una misma factura no se puede registrar dos veces para el mismo proveedor. Revisa en la lista si ya la registraron.

### ¿La compra saca plata de la caja?

No. La compra registra la mercancía. Si pagaste al proveedor con plata de la caja, regístralo como **Pago a proveedor** en Gastos.
