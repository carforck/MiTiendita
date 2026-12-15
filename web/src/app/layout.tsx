import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  // Entorno de prueba: fuera de los buscadores (quitar con DEMO_LOGIN cuando sea producción)
  ...(process.env.DEMO_LOGIN === "true" ? { robots: { index: false, follow: false } } : {}),
  title: { default: "MiTiendita", template: "%s · MiTiendita" },
  description: "Punto de venta e inventario",
};
export const viewport: Viewport = {
  themeColor: "#f5f5f7",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      {/* Aplica la preferencia de la barra lateral antes de pintar (sin parpadeo) */}
      <head><script dangerouslySetInnerHTML={{ __html: `try{var s=localStorage.getItem("mt-sb");if(s)document.documentElement.dataset.sb=s}catch(e){}` }} /></head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
