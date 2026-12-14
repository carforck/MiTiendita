import type { Role } from "@/domain/permissions";
import type { Tint } from "@/components/icons";

export const ROLE_TINT: Record<Role, Tint> = { admin: "purple", cajero: "green", comprador: "orange" };
