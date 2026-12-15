# MiTiendita

POS y control de inventario web, responsive, para tiendas de barrio. Todo corre en local por ahora.

## Carpetas
- `web/` — la app nueva: Next.js 16 + TypeScript + Tailwind 4 + Drizzle + Postgres.
  - `src/domain/` reglas de negocio puras (dinero, cobro, stock, devoluciones, caja, permisos) con tests.
  - `src/server/` servicios transaccionales (cobro, anulación, devolución, caja, kardex, auditoría).
  - `src/app/` pantallas.
- `docs/` — auditoría del sistema legado y matriz de roles.
- `referencia-php/` — clon del sistema original (solo consulta). `legacy-run/` — contenedor para correrlo.

## Arrancar (local)
```bash
podman start mt-pg              # Postgres 17 en :5433
cd web
npm run dev                     # http://localhost:3100 (recarga en caliente)
```
Primera vez o para reiniciar datos: `npm run db:push && npm run db:seed`.

## Datos de prueba con fotos (opcional, solo local)
`npm run db:seed:carulla` agrega ~60 productos reales (nombre, EAN, precio de referencia y foto) del catálogo
público de carulla.com y busca foto para los productos de demo. Necesita `web/scripts/data/carulla.local.json`
(no versionado). Las fotos son de terceros: solo para pruebas locales, no publicar.

`npm run db:seed:historia` genera ~45 días de ventas, turnos y compras (con la lógica real de la app) para ver
las gráficas del Resumen. Corre una sola vez; para repetir, `npm run db:seed` primero.

## Moneda y pagos
Pesos colombianos (COP) sin centavos. Los campos de dinero ponen los puntos de miles al digitar.
Métodos de pago: Efectivo (único con vuelto), Datáfono y Transferencia.

## Probar desde el celular o la tablet (red local)
- `npm run dev` y abrir `http://<IP-del-equipo>:3100` (misma red Wi-Fi).
- Para usar la **cámara** (escáner) hace falta HTTPS: en otra terminal `npm run lan:https` y abrir
  `https://<IP-del-equipo>:3443`. El certificado es autofirmado: la primera vez el celular pide aceptarlo
  ("Configuración avanzada → Continuar"). Si cambia la IP del equipo: `bash scripts/dev-cert.sh`.

## Código de barras y fotos
- Pistola lectora: en Vender se puede escanear en cualquier momento (Enter al final), sin enfocar el buscador.
- Cámara: botón de escáner en el buscador y en el código del producto. Requiere localhost o HTTPS.
- Foto del producto: "Tomar foto" (cámara del celular/tablet) o "Subir". Se guarda reducida (WebP 480 px) en Postgres.

## Factura por WhatsApp
Al cobrar (y en el detalle de cada venta → "Factura") está **WhatsApp** junto a Imprimir. Si el cliente tiene celular
se usa ese; si no, pide el número (y el nombre si era consumidor final) y lo guarda para la próxima compra.
Lo que se envía es la **imagen** de la factura (la misma que se imprime), nunca un texto:
- **Automático** (recomendado): con `WHATSAPP_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID` (WhatsApp Business Cloud API de Meta)
  en `web/.env.local`, la imagen llega sola al chat del cliente. A clientes que no le han escrito a la tienda en 24 h
  WhatsApp solo deja escribirles con una plantilla aprobada con encabezado de imagen: `WHATSAPP_TEMPLATE`. Detalle en `src/server/whatsapp.ts`.
- **Sin API (gratis)**: un solo botón "Enviar factura a 300…" abre el chat del cliente con un mensaje listo que
  trae el enlace de la factura (`/f/<token>`, público pero imposible de adivinar); WhatsApp lo muestra con la imagen
  de vista previa y solo hay que tocar Enviar. El mismo toque copia la imagen por si se quiere pegar completa.
  Ninguna web puede abrir un chat con un archivo ya adjunto (wa.me solo acepta texto), por eso va como enlace.
  El enlace solo abre para el cliente cuando la app está publicada en internet (en local solo dentro de la Wi‑Fi).
El pie de la factura dice "Desarrollado por Vanttage" y el teléfono de `NEXT_PUBLIC_VENDOR_PHONE`.

## Navegación
Atrás/adelante: flechas ‹ › junto al logo (escritorio/tablet) y barra superior en el móvil, que muestra a dónde vuelves.
En pantallas táctiles: deslizar → vuelve, deslizar ← avanza. La primera vez aparece una guía corta.

## Modo prueba (autenticación desactivada)
`web/.env.local` tiene `AUTH_DISABLED=true`: no se pide login y en la barra lateral aparece **"Modo prueba · ver como"**
para cambiar entre Admin, Cajero y Comprador. Los permisos de cada rol se siguen aplicando.
Para volver a exigir login, borra esa línea (la app se niega a arrancar en producción con el modo prueba activo).

## Pruebas
- `npm test` — 31 tests de reglas de negocio (dominio puro).
- `npm run test:flujo` — flujo completo contra Postgres (re-siembra la BD).
- `npm run typecheck`, `npx eslint src`.

## Sistema legado (referencia)
`podman pod start mitiendita-legacy` → http://localhost:8080 (admin@sistema.com / admin123).
