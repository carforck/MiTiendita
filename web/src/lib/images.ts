/** URL de la foto del producto, versionada con su fecha para poder cachearla sin miedo. */
export function productImageUrl(id: number, imageAt: Date | string | null | undefined): string | null {
  if (!imageAt) return null;
  return `/img/producto/${id}?v=${new Date(imageAt).getTime()}`;
}
