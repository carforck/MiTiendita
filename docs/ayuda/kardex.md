# Kardex e inventario

El registro de cada cambio de stock, con lo que había antes y lo que quedó después.

## Para qué sirve

Sirve para saber por qué el stock de un producto es el que es. Cada venta, anulación, devolución, compra, ajuste o stock inicial deja una línea con la fecha, el tipo, la cantidad, el antes, el después y quién lo hizo. Es de **solo lectura**: nadie puede editarlo ni borrarlo.

## Cómo hacerlo

### Revisar el kardex de la tienda

1. Entra a **Kardex** en el menú (sección Inventario).
2. Cada fila muestra la **fecha**, el **producto**, el **tipo** de movimiento, el **cambio** (en verde si entra, en rojo si sale), el **antes**, el **después** y el **usuario** con el detalle (por ejemplo «venta #120» o el motivo del ajuste). Se muestran los últimos 300 movimientos, del más nuevo al más viejo.

### Revisar el kardex de un producto

1. Abre el producto en **Productos**.
2. Abajo está **Kardex reciente**. Toca **Ver todo** para ir al kardex.

### Corregir el stock

El kardex no se edita. Si el stock no cuadra con lo que hay en el estante, haz un **ajuste** desde el producto: **Ajustar → Entrada o Salida**, con la cantidad y el motivo. El ajuste queda como una línea nueva. Más en [Productos](productos.md).

### Tipos de movimiento

- **Inicial**: el stock con el que se creó el producto.
- **Venta**: unidades vendidas.
- **Anulación**: unidades que vuelven al anular una venta.
- **Devolución**: unidades que el cliente devolvió.
- **Compra**: unidades que llegaron del proveedor.
- **Ajuste +** y **Ajuste −**: correcciones manuales con motivo.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Comprador | Ver el kardex y hacer ajustes de stock desde Productos. |
| Administrador | Lo mismo que el comprador. |
| Cajero | No entra al Kardex. |

## Atajos

- Desde un producto, **Ver todo** lleva al kardex.
- No tiene atajos de teclado propios.

## Preguntas frecuentes

### ¿Por qué no puedo borrar un movimiento equivocado?

Para que el historial sea confiable. Se corrige con un ajuste nuevo que explique el motivo.

### ¿La venta rápida sale en el kardex?

No. La venta rápida no descuenta inventario, por eso no deja movimiento.

### ¿Dónde veo qué productos están por acabarse?

En **Productos → Stock bajo**, en el Inicio del comprador (**Por reponer**) y en el Resumen del administrador.
