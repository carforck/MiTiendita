# Vender

El mostrador: aquí se arma la venta del cliente, producto por producto, antes de cobrar.

## Para qué sirve

Sirve para registrar lo que lleva cada cliente. Puedes buscar o escanear productos, tocar las tarjetas, cobrar montos sueltos con **Venta rápida**, apartar una venta con **En espera** para atender a otro cliente y elegir el cliente de la venta.

## Cómo hacerlo

### Armar una venta

1. Escanea el código de barras con la **pistola lectora**: el producto entra solo al carrito, aunque el cursor no esté en el buscador.
2. Si no tienes pistola, toca el ícono de cámara del buscador para **escanear con la cámara** del celular o la tablet.
3. También puedes escribir el nombre o el código en **Buscar o escanear**, o tocar la tarjeta del producto. Los botones de categoría de arriba filtran la lista.
4. Para cambiar cantidades usa **+** y **−** en cada línea del carrito. Para quitar todo, toca **Vaciar**.
5. Cuando esté lista, toca **Cobrar**. Sigue en [Cobro](cobro.md).

> En el celular el carrito está en el botón azul de abajo, que muestra el total. Tócalo para ver las líneas y cobrar.

### Cobrar algo que no tiene código (Venta rápida)

1. Toca **Venta rápida**.
2. Escribe el **monto**. La descripción y la categoría son opcionales.
3. Toca **Agregar**. Entra al carrito como una línea más.

La venta rápida **no descuenta inventario**: úsala para pan, bolsas o cosas que no están en Productos.

### Poner una venta en espera

1. Con productos en el carrito, toca **Poner en espera**. El carrito queda vacío para atender a otro cliente.
2. Arriba aparece el botón **En espera** con el número de ventas apartadas.
3. Toca **En espera** y elige la venta para retomarla. Si tenías otra venta a medias, esa pasa a espera.

### Elegir el cliente

1. En el carrito, elige el cliente en la lista (por defecto es **Consumidor final**).
2. Si no existe, toca **+** junto al cliente para crearlo sin salir de Vender.
3. Elegir el cliente es obligatorio para fiar.

### La barra del turno

Debajo del saludo está el chip del **turno** (mañana, tarde o noche) con la hora en que abriste y cuánto llevas. Tócalo para ver el **Resumen del turno**: ventas, lo vendido por método, el efectivo del cajón (oculto hasta que toques **Mostrar**), y los botones **Pausar caja**, **Cerrar caja** y **Reporte X**. Ahí también está el **Modo tablet**: botones grandes y teclado numérico en pantalla.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Cajero | Vender, usar venta rápida, poner ventas en espera, elegir o crear clientes y cobrar con su caja abierta. |
| Administrador | Lo mismo que el cajero. Además puede dar descuentos en el cobro. |
| Comprador | No entra a Vender. |

## Atajos

| Tecla | Qué hace |
|---|---|
| `F1` o `?` | Ver la lista de atajos |
| `F2` | Ir al buscador |
| `↑ ↓ ← →` | Moverse entre productos |
| `Enter` | Agregar el producto resaltado o el código escrito |
| `3*código` | Agregar 3 unidades (también `3*arroz`) |
| `*6` | Dejar la línea activa en 6 unidades |
| `+` / `−` | Sumar o restar una unidad a la línea activa |
| `Re Pág` / `Av Pág` | Cambiar la línea activa del carrito |
| `Supr` | Quitar la línea activa |
| `F3` | Venta rápida por monto |
| `F4` | Elegir cliente |
| `F9` | Cobrar |
| `Esc` | Cerrar ventana o limpiar la búsqueda |

## Preguntas frecuentes

### Escaneo un código y dice «no registrado»

Ese código no está en Productos. Revisa que esté bien leído o pide que creen el producto (administrador o comprador). Mientras tanto puedes cobrarlo con **Venta rápida**.

### ¿Por qué no me deja agregar más unidades?

La app no vende más de lo que hay en stock. Si el stock está mal, hay que corregirlo con un ajuste en Productos.

### ¿Las ventas en espera las ve otro cajero?

No. Quedan guardadas en este navegador y son solo tuyas. Si cambias de equipo no las verás. Puedes tener hasta 12.

### ¿Se pierde el carrito si recargo la página?

No. El carrito se guarda en el navegador y vuelve al recargar.

### ¿Puedo vender con la caja cerrada?

Puedes armar el carrito, pero para cobrar necesitas abrir tu caja. Arriba aparece el aviso con el enlace **Abrir caja**.
