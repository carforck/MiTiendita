import { Badge, Card, Empty } from "@/components/ui";
import { formatDateTime, formatMoney } from "@/lib/format";

export function SessionsTable({ rows }: { rows: { id: number; userName: string; openedAt: string; closedAt: string | null; expected: number | null; counted: number | null; difference: number | null }[] }) {
  if (!rows.length) return <Card><Empty title="Sin turnos todavía" /></Card>;
  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
          <th className="px-4 py-3 font-medium">Turno</th><th className="px-4 py-3 font-medium">Cajero</th><th className="px-4 py-3 font-medium">Apertura</th>
          <th className="px-4 py-3 text-right font-medium">Esperado</th><th className="px-4 py-3 text-right font-medium">Contado</th><th className="px-4 py-3 text-right font-medium">Diferencia</th>
        </tr></thead>
        <tbody className="tabular divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-3">#{r.id}</td>
              <td className="px-4 py-3">{r.userName}</td>
              <td className="px-4 py-3 text-ink-2">{formatDateTime(new Date(r.openedAt))}</td>
              <td className="px-4 py-3 text-right">{r.expected === null ? "—" : formatMoney(r.expected)}</td>
              <td className="px-4 py-3 text-right">{r.counted === null ? "—" : formatMoney(r.counted)}</td>
              <td className="px-4 py-3 text-right">
                {r.closedAt === null ? <Badge tone="accent">Abierto</Badge> : r.difference === 0 ? <Badge tone="ok">Cuadra</Badge> : <Badge tone={r.difference! > 0 ? "warn" : "danger"}>{formatMoney(r.difference!)}</Badge>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
