/** URL de la foto del producto, versionada con su fecha para poder cachearla sin miedo. */
export function productImageUrl(id: number, imageAt: Date | string | null | undefined): string | null {
  if (!imageAt) return null;
  return `/img/producto/${id}?v=${new Date(imageAt).getTime()}`;
}

/** URL del QR de cobro de un método de pago (versionada igual que las fotos). */
export function methodQrUrl(id: number, qrAt: Date | string | null | undefined): string | null {
  if (!qrAt) return null;
  return `/img/metodo-pago/${id}?v=${new Date(qrAt).getTime()}`;
}
