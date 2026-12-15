import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { readInvoiceShare } from "@/server/invoice-shares";
import { formatMoney } from "@/domain/money";
import { STORE_NAME, VENDOR, formatPhone } from "@/lib/brand";

/**
 * Factura compartida por WhatsApp (/f/<token>): página pública, sin sesión.
 * Las etiquetas og:image hacen que WhatsApp muestre la imagen de la factura como vista previa del enlace.
 */
export async function generateMetadata({ params }: PageProps<"/f/[token]">): Promise<Metadata> {
  const { token } = await params;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3100";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const image = `${proto}://${host}/f/${token}/imagen`;
  return {
    title: `Tu factura · ${STORE_NAME}`,
    description: `Factura de tu compra en ${STORE_NAME}.`,
    robots: { index: false, follow: false },
    openGraph: { title: `Tu factura de ${STORE_NAME}`, description: "Toca para ver la factura completa.", images: [{ url: image, type: "image/png" }], type: "website" },
  };
}

async function Invoice({ params }: { params: PageProps<"/f/[token]">["params"] }) {
  const { token } = await params;
  const share = await readInvoiceShare(token);
  if (!share) notFound();
  const src = `/f/${token}/imagen`;
  return (
    <>
      <h1 className="text-center text-lg font-semibold">Factura de venta #{share.saleId}</h1>
      <p className="tabular mb-4 text-center text-sm text-ink-2">{share.createdAt.toLocaleDateString("es-CO")} · Total {formatMoney(share.total)}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- PNG propio generado al cobrar */}
      <img src={src} alt={`Factura de venta #${share.saleId}`} className="w-full rounded-2xl border border-line bg-white shadow-card" />
      <a href={src} download={`factura-${share.saleId}.png`} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-medium text-white">
        <Download className="size-4" /> Descargar factura
      </a>
    </>
  );
}

export default function FacturaPage({ params }: PageProps<"/f/[token]">) {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 py-8">
      <Suspense fallback={<div className="mx-auto mt-20 size-8 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Cargando factura" />}>
        <Invoice params={params} />
      </Suspense>
      <p className="mt-8 text-center text-[12px] leading-relaxed text-ink-3">
        Software desarrollado por <span className="font-semibold text-ink-2">{VENDOR.name}</span> · ¿Quieres este sistema para tu negocio?<br />
        {VENDOR.phone ? <>Contacto: {formatPhone(VENDOR.phone)} · </> : null}
        <a href={`https://${VENDOR.site}`} className="underline">{VENDOR.site}</a>
      </p>
    </main>
  );
}
