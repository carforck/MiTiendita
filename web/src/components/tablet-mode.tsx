"use client";
import { useSyncExternalStore } from "react";

/**
 * Modo tablet: botones grandes y teclado numérico en pantalla.
 * Por defecto se activa en pantallas táctiles de 768 px o más; el usuario puede forzarlo con el botón (se recuerda).
 */
const KEY = "mt-tablet-mode";
const listeners = new Set<() => void>();
const auto = () => window.matchMedia("(pointer: coarse) and (min-width: 768px)").matches;
function read(): boolean {
  const v = localStorage.getItem(KEY);
  return v === null ? auto() : v === "1";
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(pointer: coarse)");
  mq.addEventListener("change", cb);
  return () => { listeners.delete(cb); mq.removeEventListener("change", cb); };
}
export function setTabletMode(on: boolean) {
  localStorage.setItem(KEY, on ? "1" : "0");
  listeners.forEach((l) => l());
}
export function useTabletMode(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
