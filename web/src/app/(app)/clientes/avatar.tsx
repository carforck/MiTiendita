import clsx from "clsx";
import { initials } from "@/domain/customers";

/** Degradados suaves estilo Contactos de iOS; el color sale del id para que sea estable. */
const PALETTE = [
  "from-[#ff8a80] to-[#ff3b30]", "from-[#ffb74d] to-[#ff9500]", "from-[#5ee07a] to-[#28b14a]", "from-[#5ac8fa] to-[#007aff]",
  "from-[#a78bfa] to-[#5856d6]", "from-[#f48fb1] to-[#ff2d55]", "from-[#64d2ff] to-[#30b0c7]", "from-[#d0a0f0] to-[#af52de]",
] as const;

export function CustomerAvatar({ id, name, size = "md", className }: { id: number; name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "grid shrink-0 select-none place-items-center rounded-full bg-gradient-to-b font-semibold text-white shadow-sm",
        PALETTE[Math.abs(id) % PALETTE.length],
        size === "sm" && "size-8 text-[12px]",
        size === "md" && "size-10 text-[14px]",
        size === "lg" && "size-16 text-[22px]",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
