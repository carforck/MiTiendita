import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false,
  // Cabeceras de seguridad básicas. Sin CSP por ahora: el login usa video, Lottie y un script de arranque en línea.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ],
    }];
  },
  // El botón flotante "N" de Next tapa la barra de pestañas en el celular
  devIndicators: false,
  // Abrir el servidor de desarrollo desde otros equipos de la red local (tablet, celular)
  allowedDevOrigins: ["192.168.1.10", "192.168.1.28", "10.42.0.1", "*.local"],
  // No registrar argumentos de Server Actions en la terminal (incluyen contraseñas)
  logging: { serverFunctions: false },
  partialPrefetching: true,
  // Fotos de producto: el navegador las reduce antes de enviarlas; margen por si llega una sin reducir
  experimental: { serverActions: { bodySizeLimit: "7mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
