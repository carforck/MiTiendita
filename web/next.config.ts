import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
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
