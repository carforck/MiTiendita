import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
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
