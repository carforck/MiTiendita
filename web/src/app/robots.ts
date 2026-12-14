import type { MetadataRoute } from "next";

/** Mientras sea un entorno de prueba (DEMO_LOGIN) no se indexa nada; luego se abre solo lo público. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.DEMO_LOGIN === "true") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: ["/login", "/legal/"], disallow: "/" } };
}
