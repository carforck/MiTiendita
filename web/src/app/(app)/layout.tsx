import { Suspense } from "react";
import { authDisabled, requirePage } from "@/server/auth";
import { Nav } from "@/components/nav";

async function UserNav() {
  const user = await requirePage();
  return <Nav user={{ name: user.name, role: user.role }} devMode={authDisabled} />;
}

/** El marco se prerenderiza; la navegación (depende de la sesión) y la página llegan por streaming. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-line bg-glass md:block" />}>
        <UserNav />
      </Suspense>
      <main className={authDisabled ? "pb-24 pt-14 md:pb-0 md:pl-60 md:pt-0" : "pb-24 md:pb-0 md:pl-60"}>{children}</main>
    </div>
  );
}
