# Cobro

La ventana que se abre al tocar **Cobrar** en Vender: aquí se dice cómo paga el cliente y se confirma la venta.

## Para qué sirve

Sirve para recibir el pago sin errores: calcula el vuelto, permite pagar con varios métodos a la vez (por ejemplo, parte en efectivo y parte con transferencia), muestra el **QR** y la **llave Bre-B** de la tienda para que el cliente transfiera, y deja fiar a clientes de confianza.

## Cómo hacerlo

### Cobrar en efectivo

1. Toca **Cobrar** (o `F9`).
2. Con **Efectivo** elegido, toca los billetes que te entregó el cliente (**+2.000**, **+5.000**, **+10.000**, **+20.000**, **+50.000**, **+100.000**) o escribe el monto. Si paga justo, toca **Exacto**.
3. Toca **Confirmar cobro**.
4. En **Venta lista** ves el total y el **vuelto** en grande para entregarlo bien.

### Cobrar con datáfono o transferencia

1. En **Método de pago** elige **Datáfono** o **Transferencia**.
2. Si el método tiene canales (por ejemplo Nequi, Daviplata, Bancolombia), toca el canal por el que pagó.
3. Si el método pide referencia, escribe el **número de aprobación** o el **comprobante** (es opcional).
4. Toca **Confirmar cobro**.

### Mostrar el QR al cliente

1. Al elegir un método que tiene QR, el cobro muestra el **QR**, la **llave** y el **titular** de la cuenta.
2. Toca **Mostrar al cliente** para verlo a pantalla completa y que el cliente lo escanee. Toca **Volver al cobro** al terminar.
3. Si el cliente prefiere copiar la llave, toca **Copiar llave**.
4. Confirma el cobro solo cuando veas que la transferencia llegó.

### Pagar con varios métodos

1. Escribe primero lo que paga con un método (por ejemplo, $10.000 en efectivo).
2. Cambia al otro método. Con el campo vacío, `Enter` completa lo que falta con ese método.
3. Toca **Confirmar cobro**.

### Fiar una venta

1. Antes de cobrar, elige el cliente en el carrito. Debe tener el fiado activo.
2. En el cobro toca **Fiado**. Verás lo que **debe**, su **cupo** y lo **disponible**.
3. Toca **Fiar lo que falta**. Si paga una parte, pon primero esa parte en efectivo u otro método y el resto queda fiado.
4. Si la venta pasa el cupo, la app pide el **PIN de un administrador** para autorizarla.
5. Toca **Confirmar cobro**. Más en [Clientes y fiado](clientes.md).

### Dar un descuento (administrador)

En el cobro, el administrador ve **Descuento a la venta**. Escribe el valor y toca **Aplicar descuento** antes de confirmar.

### Después del cobro

En **Venta lista** puedes:

- ver el **ticket** e **Imprimir**;
- enviar la factura por **WhatsApp** como imagen (si el cliente no tiene celular, la app lo pide y lo guarda para la próxima);
- tocar **Nueva venta** para seguir.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Cajero | Cobrar con cualquier método activo, fiar dentro del cupo del cliente y enviar la factura. Necesita su caja abierta. |
| Administrador | Todo lo del cajero, dar descuentos y autorizar con su PIN un fiado que pasa el cupo. |
| Comprador | No cobra. |

## Atajos

| Tecla | Qué hace |
|---|---|
| `F9` | Abrir el cobro y, dentro, confirmar |
| `↑ ↓` | Cambiar de método de pago |
| `Alt+1`, `Alt+2`… | Elegir el método por su número |
| `Enter` con el campo vacío | Completar lo que falta con ese método |
| `Enter` | Confirmar el cobro |
| `Esc` | Cerrar el cobro sin cobrar |

## Preguntas frecuentes

### ¿Por qué no me deja poner más plata en datáfono o transferencia?

Porque el vuelto solo sale del efectivo. Datáfono, transferencia y fiado no pueden pasar del total de la venta.

### Dice «Falta $…» y no me deja confirmar

Lo recibido no alcanza para el total. Agrega billetes, toca **Exacto** o completa con otro método.

### No aparece «Fiado» en el cobro

Revisa que hayas elegido el cliente en el carrito y que ese cliente tenga **Puede fiar** activo. Solo el administrador lo activa.

### ¿Se puede cobrar dos veces la misma venta por error?

No. Si el cobro se demora o se corta la conexión y lo intentas de nuevo, la app reconoce que es la misma venta y no la duplica.

### ¿Dónde se configura el QR y la llave?

En [Métodos de pago](metodos-pago.md). Solo el administrador puede cambiarlos.
