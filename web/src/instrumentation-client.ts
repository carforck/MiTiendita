// Corre en el navegador antes que la app. Avisa a la barra de progreso (components/nav-progress.tsx)
// cada vez que empieza una navegación del App Router.
export function onRouterTransitionStart(url: string, navigationType: "push" | "replace" | "traverse") {
  window.dispatchEvent(new CustomEvent("mt:nav-start", { detail: { url, navigationType } }));
}
