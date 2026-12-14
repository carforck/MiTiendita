import "server-only";
import sharp from "sharp";
import { BizError } from "./errors";

const MAX_INPUT = 6 * 1024 * 1024; // 6 MB de entrada; se guarda reducida

/**
 * Reduce y normaliza una foto a WebP (respeta la orientación de la cámara del celular).
 * - square: cuadrada sobre fondo blanco (foto de catálogo).
 * - si no: conserva la proporción dentro de size×size (soportes: facturas, recibos).
 */
export async function toWebp(input: Buffer, { size, square, quality = 80 }: { size: number; square: boolean; quality?: number }): Promise<Buffer> {
  if (input.length === 0) throw new BizError("imagen_vacia", "El archivo está vacío.");
  if (input.length > MAX_INPUT) throw new BizError("imagen_grande", "La foto pesa más de 6 MB.");
  try {
    const img = sharp(input, { failOn: "error", limitInputPixels: 40_000_000 }).rotate();
    const sized = square
      ? img.resize(size, size, { fit: "contain", background: "#ffffff", withoutEnlargement: false })
      : img.resize(size, size, { fit: "inside", withoutEnlargement: true });
    return await sized.flatten({ background: "#ffffff" }).webp({ quality }).toBuffer();
  } catch {
    throw new BizError("imagen_invalida", "El archivo no es una imagen válida (usa JPG, PNG o WebP).");
  }
}
