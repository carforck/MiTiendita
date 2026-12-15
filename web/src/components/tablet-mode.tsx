"use client";
import { useSyncExternalStore } from "react";

/**
 * Modo tablet: botones grandes y teclado numérico en pantalla.
 * Automático: se activa solo en pantallas táctiles (pointer: coarse) de 768 px de ancho o más.
 * En celular (táctil pero angosto) queda apagado y se usa el teclado numérico nativo.
 * Desde el resumen del turno se puede forzar ("Siempre" / "Nunca"); la preferencia queda en este equipo.
 */
export type TabletPref = "auto" | "on" | "off";
const KEY = "mt-tablet-pref";
const QUERY = "(pointer: coarse) and (min-width: 768px)";
const listeners = new Set<() => void>();

export function tabletAuto(): boolean {
  return window.matchMedia(QUERY).matches;
}
function readPref(): TabletPref {
  const v = localStorage.getItem(KEY);
  return v === "on" || v === "off" ? v : "auto";
}
function read(): boolean {
  const p = readPref();
  return p === "auto" ? tabletAuto() : p === "on";
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  // Rotar la tablet o cambiar el tamaño de la ventana vuelve a evaluar el modo automático
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); mq.removeEventListener("change", cb); window.removeEventListener("storage", onStorage); };
}
export function setTabletPref(p: TabletPref) {
  if (p === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, p);
  localStorage.removeItem("mt-tablet-mode"); // interruptor viejo: ya no se usa
  listeners.forEach((l) => l());
}
export function useTabletMode(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
export function useTabletPref(): TabletPref {
  return useSyncExternalStore(subscribe, readPref, () => "auto");
}
