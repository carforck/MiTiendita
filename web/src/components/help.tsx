import Link from "next/link";
import clsx from "clsx";
import {
  Boxes, Banknote, CircleQuestionMark, ClipboardList, CreditCard, House, Megaphone, Receipt, ReceiptText, Rocket, ShieldCheck, ShoppingBag,
  Sparkles, Truck, UserCog, UserRound, Users, Wallet,
} from "lucide-react";
import { tint } from "@/components/icons";
import { helpTopic, type HelpIconName } from "@/lib/help-topics";

const ICONS: Record<HelpIconName, typeof House> = {
  rocket: Rocket, megaphone: Megaphone, house: House, "shopping-bag": ShoppingBag, banknote: Banknote, wallet: Wallet, receipt: Receipt,
  users: Users, "receipt-text": ReceiptText, boxes: Boxes, truck: Truck, "clipboard-list": ClipboardList, "shield-check": ShieldCheck,
  "user-cog": UserCog, "credit-card": CreditCard, sparkles: Sparkles, "user-round": UserRound,
};

/** Cuadro de color con el ícono del módulo, igual que en el menú. */
export function HelpTopicIcon({ name, color, size = "md", className }: { name: HelpIconName; color: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = ICONS[name] ?? CircleQuestionMark;
  return (
    <span className={clsx("grid shrink-0 place-items-center text-white shadow-sm", tint(color).solid,
      size === "sm" && "size-7 rounded-[8px]", size === "md" && "size-9 rounded-[10px]", size === "lg" && "size-12 rounded-[14px]", className)}>
      <Icon className={size === "lg" ? "size-6" : size === "md" ? "size-[18px]" : "size-4"} strokeWidth={2.1} />
    </span>
  );
}

/**
 * Botón "?" discreto del encabezado: lleva a la ayuda del módulo. `tone="glass"` para ponerlo sobre una foto.
 */
export function HelpButton({ slug, className, tone = "plain" }: { slug: string; className?: string; tone?: "plain" | "glass" }) {
  const t = helpTopic(slug);
  const label = `Ayuda: ${t?.title ?? "cómo funciona"}`;
  return (
    <Link href={`/ayuda/${slug}`} prefetch={false} aria-label={label} title={label} data-testid="help-button"
      className={clsx("no-print inline-grid size-7 shrink-0 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-accent",
        tone === "glass" ? "bg-white/20 text-white ring-1 ring-white/30 backdrop-blur hover:bg-white/30" : "border border-line bg-surface text-ink-2 hover:border-accent hover:text-accent",
        className)}>
      <CircleQuestionMark className="size-4" strokeWidth={2} aria-hidden />
    </Link>
  );
}
