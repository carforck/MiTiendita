# Caja

El turno de caja de cada cajero: se abre con la base, se registran entradas, salidas y gastos, se pausa cuando te alejas y se cierra contando el efectivo.

## Para qué sirve

Sirve para saber cuánta plata debe haber en el cajón y comprobarlo al final del turno. El cierre es **ciego**: el cajero cuenta sin ver cuánto debería haber, y la app compara. Así el conteo es honesto y las diferencias quedan registradas. También da los reportes **X** (corte parcial) y **Z** (cierre del turno).

## Cómo hacerlo

### Abrir la caja

1. Entra a **Caja**.
2. Cuenta el efectivo con el que empiezas y escríbelo en **Fondo inicial del cajón**.
3. Si te dejan plata separada para pagar proveedores, escríbela en **Fondo aparte para proveedores** (opcional). Se cuenta aparte al cerrar.
4. Toca **Abrir caja**. Ya puedes vender.

### Registrar una entrada o salida de efectivo

1. En **Entrada o salida de efectivo**, elige **Entrada** o **Salida**.
2. Escribe el monto y el **motivo** (por ejemplo, cambio de billetes o consignación).
3. Toca **Registrar**.

Para gastos y pagos a proveedores no uses la salida: usa **Registrar gasto o pago**. Más en [Gastos](gastos.md).

### Pausar la caja

1. En Vender, toca **Pausar** en la barra del turno (o **Pausar caja** en el resumen del turno).
2. La pantalla queda bloqueada con **Caja en pausa** y nadie puede usarla.
3. Para seguir, escribe tu **PIN** en el teclado. Si no tienes PIN, toca **Usar contraseña**.
4. Si otra persona va a usar el equipo, toca **Cambiar de usuario**.

La caja también se pausa **sola tras 5 minutos sin uso** en Vender o en Caja. El PIN se crea en [Mi perfil](perfil.md). En la versión de demostración, la pantalla de pausa muestra el PIN de prueba.

### Sacar un Reporte X (corte parcial)

1. En Caja toca **Reporte X (parcial)**, o en Vender abre el resumen del turno y toca **Reporte X (corte parcial)**.
2. Verás las ventas por método, lo vendido a fiado, las anulaciones, devoluciones, abonos y gastos hasta ese momento.
3. El turno **sigue abierto**: el Reporte X no cierra la caja. Puedes **Imprimir**.

### Cerrar la caja (arqueo ciego)

1. En Caja toca **Contar y cerrar caja**.
2. **Paso 1 de 2 · Cuenta el efectivo**: escribe cuántos billetes y monedas hay de cada valor. La app suma el total.
3. Si tienes fondo aparte, cuéntalo también en su casilla.
4. Toca **Confirmar conteo**. La app compara y te dice si **cuadra**, **sobra** o **falta**. Si la diferencia es pequeña, la caja queda cerrada.
5. **Paso 2 de 2**: si la diferencia pasa de **$2.000**, escribe la **justificación** (mínimo 10 letras) y toca **Cerrar caja con justificación**. Queda en el turno y en Auditoría.
6. Al terminar toca **Ver reporte Z** para revisarlo e imprimirlo. Tiene espacio para la firma del cajero y del supervisor.

### Revisar turnos anteriores

Abajo en Caja está la lista de turnos: apertura, gastos y pagos, esperado, contado, diferencia y fondo aparte. Toca **Corte X** o **Corte Z** para abrir el reporte de ese turno.

## Quién puede

| Rol | Qué puede hacer |
|---|---|
| Cajero | Abrir y cerrar su propio turno, registrar entradas, salidas y gastos, pausar y sacar sus reportes X y Z. No ve el efectivo esperado en Caja hasta cerrar. |
| Administrador | Lo mismo con su propio turno, y además ve el efectivo esperado y los turnos y arqueos de **todos** los cajeros. |
| Comprador | No maneja caja. |

## Atajos

- En la pantalla de pausa puedes escribir el PIN con el teclado numérico y confirmar con `Enter`.
- En el contador de billetes usa **+** y **−** de cada valor, o escribe la cantidad.

## Preguntas frecuentes

### ¿Por qué no veo cuánto debería haber en el cajón?

Porque el cierre es ciego: así el conteo no se acomoda al número esperado. Lo verás al cerrar, junto con la diferencia.

### Me equivoqué en el conteo. ¿Puedo corregirlo?

Antes de confirmar puedes cambiar las cantidades. Una vez cerrada la caja, el cierre no se edita; explica la diferencia en la justificación u observaciones.

### ¿Lo que fié entra a la caja?

No. Lo fiado es venta, pero no es dinero recibido. En el reporte sale como **Vendido a fiado**. Los **abonos en efectivo** sí entran al cajón.

### No me reconoce el PIN

Revisa que sea el tuyo, de 4 a 6 números. Si no lo recuerdas, toca **Usar contraseña** y luego cámbialo en Mi perfil.

### ¿Puedo tener dos cajas abiertas?

Cada cajero tiene su propio turno. Varios cajeros pueden tener caja abierta a la vez, cada uno con su cajón.
