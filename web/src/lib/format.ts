export { formatMoney } from "@/domain/money";
const dt = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const t = new Intl.DateTimeFormat("es-CO", { timeStyle: "short", timeZone: "America/Bogota" });
// Node y los navegadores usan espacios distintos (U+202F, U+00A0) en "a. m."; se unifican para que
// el HTML del servidor coincida con el del navegador.
const norm = (s: string) => s.replace(/[\s\u202f\u00a0]+/g, "\u00a0");
export const formatDateTime = (d: Date) => norm(dt.format(d));
export const formatTime = (d: Date) => norm(t.format(d));
