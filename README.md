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
