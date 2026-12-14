"use client";
import dynamic from "next/dynamic";
import PageSkeleton from "@/components/page-skeleton";

/** El POS lee el carrito guardado en localStorage: se renderiza solo en el navegador. */
export const PosClient = dynamic(() => import("./pos").then((m) => m.Pos), { ssr: false, loading: () => <PageSkeleton /> });
