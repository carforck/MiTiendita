# Clientes y fiado

La lista de clientes de la tienda, con su historial de compras y su cuenta de fiado.

## Para qué sirve

Sirve para conocer a los clientes frecuentes y manejar el **fiado** (venta a crédito) con orden: cada cliente tiene un **cupo**, la app no deja fiar más de eso sin autorización, registra cada abono y muestra quién debe en **Por cobrar**.

## Cómo hacerlo

### Crear un cliente

1. En **Clientes** toca **Nuevo cliente** (o **+** junto al cliente en Vender).
2. Escribe el **nombre**. Documento (CC o NIT), celular y correo son opcionales. Si es NIT, la app te sugiere el dígito de verificación.
3. Toca **Crear cliente**.

### Buscar un cliente

Escribe en el buscador su nombre, documento o celular. Toca el cliente para abrir su ficha con el total comprado, la última compra y el historial.

### Activar el fiado (administrador)

1. Abre la ficha del cliente y toca **Editar**.
2. Activa **Puede fiar** y escribe el **cupo máximo**: lo máximo que puede deber.
3. Toca **Guardar cambios**.

Por defecto nadie tiene fiado. Dáselo solo a clientes de confianza.

### Venderle fiado

1. En Vender elige el cliente en el carrito.
2. En el cobro toca **Fiado** y **Fiar lo que falta**. Si paga una parte, pon esa parte primero con otro método.
3. Si pasa el cupo, el administrador escribe su PIN para autorizar. Más en [Cobro](cobro.md).

### Registrar un abono

1. Abre la ficha del cliente y toca **Registrar abono**.
2. Escribe **cuánto abona** (puedes tocar **Todo** o, en saldos grandes, **La mitad**). Nunca más de lo que debe.
3. Elige **con qué paga**. En efectivo necesitas tu caja abierta: el dinero entra a tu cajón y sale en el Reporte X como **Abonos de fiado**.
4. Toca **Registrar abono**. La app te dice cuánto queda debiendo o si quedó a paz y salvo.

### Cobrar por WhatsApp

En la ficha toca **Cobrar por WhatsApp**. Se abre el chat del cliente con un mensaje amable con el nombre de la tienda y el saldo. Necesita el celular del cliente: si no lo tiene, toca **Editar** y agrégalo.

### Ver quién debe

Toca **Por cobrar** arriba en Clientes. Verás a quienes deben, de mayor a menor saldo, desde cuándo deben y si pasaron el cupo.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Cajero | Crear y editar clientes, ver su ficha con **sus** ventas a ese cliente, vender fiado dentro del cupo, registrar abonos, cobrar por WhatsApp y ver Por cobrar. Ve el saldo y los movimientos de fiado de toda la tienda para poder cobrar. |
| Administrador | Todo lo anterior con el historial completo, activar o quitar el fiado, cambiar el cupo, autorizar con su PIN fiados sobre el cupo y eliminar o desactivar clientes. |
| Comprador | No entra a Clientes. |

## Atajos

- En Vender, `F4` lleva directo a elegir el cliente.
- En el buscador de clientes puedes escribir parte del nombre, del documento o del celular.

## Preguntas frecuentes

### ¿Qué pasa si quito el fiado a un cliente que debe?

La deuda no se borra. Ya no se le puede fiar más, pero sus abonos se siguen recibiendo.

### ¿El fiado cuenta como plata en la caja?

No. Lo fiado es venta, pero no es dinero: no entra al efectivo esperado. Cuando el cliente abona en efectivo, ese abono sí entra al cajón.

### ¿Qué pasa con el fiado si anulo o devuelvo una venta fiada?

Se rebaja del saldo del cliente lo que aún debía de esa venta. Si ya lo había abonado, se le devuelve el dinero.

### ¿Puedo borrar un cliente?

Solo el administrador, y solo si nunca compró. Si tiene historial, la app ofrece **Desactivar**: deja de aparecer al vender, pero su historial se conserva y se puede reactivar.
