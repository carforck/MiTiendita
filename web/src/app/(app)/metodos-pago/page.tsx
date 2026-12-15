import { requirePage } from "@/server/auth";
import { listMethods } from "@/server/methods";
import { PageHeader } from "@/components/ui";
import { MethodsPanel } from "./methods-panel";
import { methodQrUrl } from "@/lib/images";

export const metadata = { title: "Métodos de pago" };

export default async function MetodosPagoPage() {
  await requirePage("settings.manage");
  const methods = await listMethods();
  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <MethodsPanel
        header={<PageHeader title="Métodos de pago" subtitle="Lo que el cajero ve al cobrar. Nequi, Daviplata y demás billeteras van como canales de Transferencia." />}
        methods={methods.map(({ qrAt, ...x }) => ({ ...x, channels: x.channels ?? [], payKey: x.payKey ?? "", payHolder: x.payHolder ?? "", qrUrl: methodQrUrl(x.id, qrAt) }))}
      />
    </div>
  );
}
