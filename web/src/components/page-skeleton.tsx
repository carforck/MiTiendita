export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse p-4 md:p-8" aria-busy="true" aria-label="Cargando">
      <div className="mb-6 h-8 w-48 rounded-lg bg-line/60" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-[var(--radius-card)] bg-surface shadow-card" />)}
      </div>
      <div className="mt-4 h-64 rounded-[var(--radius-card)] bg-surface shadow-card" />
    </div>
  );
}
