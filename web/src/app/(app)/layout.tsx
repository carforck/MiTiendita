import { Suspense } from "react";
import { authDisabled, demoLogin, requirePage } from "@/server/auth";
import { DEMO_PIN } from "@/domain/pin";
import { Nav } from "@/components/nav";
import { can } from "@/domain/permissions";
import { pendingExpenseCount } from "@/server/expenses";
import { Toaster } from "@/components/toast";
import { NavProgress } from "@/components/nav-progress";

async function UserNav() {
  const user = await requirePage();
  // Distintivo de gastos pendientes por aprobar (solo para quien los revisa)
  const pending = can(user.role, "expense.review") ? await pendingExpenseCount() : 0;
  return <Nav user={{ name: user.name, role: user.role }} devMode={authDisabled} demoPin={demoLogin ? DEMO_PIN : undefined} badges={{ "/gastos": pending }} />;
}

/** El marco se prerenderiza; la navegación (depende de la sesión) y la página llegan por streaming. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<aside className="fixed inset-y-0 left-0 hidden w-[var(--sb-w)] border-r border-line bg-glass md:block" />}>
        <UserNav />
      </Suspense>
      {/* Móvil: barra superior (atrás/adelante) y pestañas abajo; desde md, barra lateral */}
      {/* Avisos de cada proceso y barra de carga al cambiar de página */}
      <NavProgress />
      <Toaster />
      <main className="pb-24 pt-[var(--app-top)] md:pb-0 md:pl-[var(--sb-w)] md:transition-[padding] md:duration-200">{children}</main>
    </div>
  );
}
