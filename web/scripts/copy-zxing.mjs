// Copia el WebAssembly del lector de códigos a public/ para servirlo localmente (sin CDN).
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/zxing", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/zxing/zxing_reader.wasm");
console.log("zxing_reader.wasm copiado a public/zxing/");
