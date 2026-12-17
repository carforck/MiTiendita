import { requirePage } from "@/server/auth";
import { loadHelpIndex } from "@/server/help";
import { ROLE_LABEL } from "@/domain/permissions";
import { HelpIndex } from "./help-index";

export const metadata = { title: "Ayuda" };

export default async function AyudaPage() {
  const user = await requirePage();
  const entries = await loadHelpIndex();
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <div className="mb-5">
        <h1 className="text-[28px] font-semibold tracking-tight">Ayuda</h1>
        <p className="mt-0.5 text-sm text-ink-2">Cómo funciona MiTiendita, pantalla por pantalla. Primero lo de tu rol ({ROLE_LABEL[user.role]}).</p>
      </div>
      <HelpIndex entries={entries} role={user.role} />
    </div>
  );
}
