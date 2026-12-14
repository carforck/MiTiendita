export { formatMoney } from "@/domain/money";
const dt = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const t = new Intl.DateTimeFormat("es-CO", { timeStyle: "short", timeZone: "America/Bogota" });
export const formatDateTime = (d: Date) => dt.format(d);
export const formatTime = (d: Date) => t.format(d);
