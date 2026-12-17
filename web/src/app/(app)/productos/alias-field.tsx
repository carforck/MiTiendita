"use client";
import { useState, useTransition } from "react";
import { Plus, Sparkles, X } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { toast } from "@/components/toast";
import { ALIAS_MAX, ALIASES_MAX, validateAliases } from "@/domain/assistant/aliases";
import { saveAliasesAction } from "./actions";

/** Cómo le dicen al producto en la tienda: el Ayudante lo encuentra con estas palabras. */
export function AliasField({ productId, initial }: { productId: number; initial: string[] }) {
  const [aliases, setAliases] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = aliases.join("|") !== saved.join("|");

  const add = () => {
    const v = validateAliases([...aliases, draft]);
    if (!v.ok) { setError(v.error); return; }
    setAliases(v.value); setDraft(""); setError(null);
  };
  const save = () => start(async () => {
    const r = await saveAliasesAction(productId, aliases);
    if (!r.ok) { setError(r.message); return; }
    setSaved(r.data.aliases); setAliases(r.data.aliases);
    toast.success("Alias guardados", { detail: "El Ayudante ya los reconoce." });
  });

  return (
    <Card className="mt-6 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold"><Sparkles className="size-4 text-accent" /> Alias para el Ayudante</h2>
      <p className="mt-0.5 text-sm text-ink-2">Cómo lo piden en la tienda. Ej.: «pan», «pola», «la roja». Si dos productos tienen el mismo alias, el Ayudante pregunta cuál.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {aliases.length === 0 && <span className="text-sm text-ink-3">Sin alias.</span>}
        {aliases.map((a) => (
          <span key={a} className="flex h-8 items-center gap-1 rounded-full bg-accent-soft pl-3 pr-1 text-sm text-accent">
            {a}
            <button type="button" onClick={() => setAliases(aliases.filter((x) => x !== a))} aria-label={`Quitar alias ${a}`} className="grid size-6 place-items-center rounded-full hover:bg-accent/15"><X className="size-3.5" /></button>
          </span>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mt-3 flex gap-2">
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} maxLength={ALIAS_MAX} disabled={aliases.length >= ALIASES_MAX}
          placeholder="Nuevo alias" aria-label="Nuevo alias"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-[16px] outline-none focus:border-accent sm:text-sm" />
        <Button type="submit" variant="secondary" disabled={!draft.trim()}><Plus className="size-4" /> Agregar</Button>
      </form>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      {dirty && <div className="mt-3 flex justify-end"><Button onClick={save} pending={pending} pendingText="Guardando…">Guardar alias</Button></div>}
    </Card>
  );
}
