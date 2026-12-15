import Link from "next/link";
import { FileText } from "lucide-react";
import { Badge, Card, Empty } from "@/components/ui";
import { formatDateTime, formatMoney } from "@/lib/format";

type Row = {
  id: number; userName: string; openedAt: string; closedAt: string | null; expected: number | null; counted: number | null; difference: number | null;
  spent: number; fundOpening: number; fundDifference: number | null;
};

function Diff({ closed, difference }: { closed: boolean; difference: number | null }) {
  if (!closed) return <Badge tone="accent">Abierto</Badge>;
  if (difference === null) return <span className="text-ink-3">—</span>;
  return difference === 0 ? <Badge tone="ok">Cuadra</Badge> : <Badge tone={difference > 0 ? "warn" : "danger"}>{formatMoney(difference)}</Badge>;
}

export function SessionsTable({ rows }: { rows: Row[] }) {
  if (!rows.length) return <Card><Empty title="Sin turnos todavía" /></Card>;
  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
          <th className="px-4 py-3 font-medium">Turno</th><th className="px-4 py-3 font-medium">Cajero</th><th className="px-4 py-3 font-medium">Apertura</th>
          <th className="px-4 py-3 text-right font-medium">Gastos y pagos</th>
          <th className="px-4 py-3 text-right font-medium">Esperado</th><th className="px-4 py-3 text-right font-medium">Contado</th><th className="px-4 py-3 text-right font-medium">Diferencia</th>
          <th className="px-4 py-3 text-right font-medium">Fondo aparte</th>
          <th className="relative px-4 py-3 text-right font-medium"><span className="sr-only">Corte</span></th>
        </tr></thead>
        <tbody className="tabular divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-3"><Link href={`/caja/turno/${r.id}`} className="font-medium text-accent">#{r.id}</Link></td>
              <td className="whitespace-nowrap px-4 py-3">{r.userName}</td>
              <td className="whitespace-nowrap px-4 py-3 text-ink-2">{formatDateTime(new Date(r.openedAt))}</td>
              <td className="px-4 py-3 text-right">{r.spent ? formatMoney(r.spent) : <span className="text-ink-3">—</span>}</td>
              <td className="px-4 py-3 text-right">{r.expected === null ? "—" : formatMoney(r.expected)}</td>
              <td className="px-4 py-3 text-right">{r.counted === null ? "—" : formatMoney(r.counted)}</td>
              <td className="px-4 py-3 text-right"><Diff closed={r.closedAt !== null} difference={r.difference} /></td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                {r.fundOpening > 0 ? (
                  <span className="inline-flex items-center gap-2"><span className="text-xs text-ink-2">{formatMoney(r.fundOpening)}</span><Diff closed={r.closedAt !== null} difference={r.fundDifference} /></span>
                ) : <span className="text-ink-3">—</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                <Link href={`/caja/turno/${r.id}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft" aria-label={`Ver el corte ${r.closedAt ? "Z" : "X"} del turno ${r.id}`}>
                  <FileText className="size-3.5" /> {r.closedAt ? "Corte Z" : "Corte X"}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
