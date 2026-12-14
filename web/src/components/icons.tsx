import {
  Apple, Baby, Banana, Bandage, Banknote, Bath, Battery, Bean, Beef, Beer, BottleWine, BrushCleaning, CakeSlice, Candy, Carrot, Cheese,
  Cherry, Cigarette, Citrus, Coffee, CookingPot, Cookie, CreditCard, Croissant, CupSoda, Donut, Droplet, Droplets, Drumstick, Egg, EggFried,
  Fish, Flame, Gift, GlassWater, Grape, Ham, Hamburger, IceCreamBowl, IceCreamCone, Landmark, Leaf, Lightbulb, Lollipop, Milk, Newspaper, Nut,
  Package, PawPrint, Pencil, Pill, Pizza, Popcorn, Popsicle, Salad, Sandwich, Scroll, ShoppingBasket, Smartphone, Snowflake, Soup, Sparkles,
  SprayCan, Sprout, Tag, Ticket, Toothbrush, WashingMachine, Wheat, Wine,
  Factory, HandCoins, House, ReceiptText, ShoppingBag, TriangleAlert, Truck, Wrench, Zap,
  type LucideProps,
} from "lucide-react";
import clsx from "clsx";
import type { CatalogIcon, CategoryColor } from "@/domain/products";

const MAP = {
  banknote: Banknote, "credit-card": CreditCard, smartphone: Smartphone, landmark: Landmark, package: Package,
  wheat: Wheat, bean: Bean, droplet: Droplet, candy: Candy, salad: Salad, soup: Soup, coffee: Coffee, milk: Milk, egg: Egg, cheese: Cheese,
  "ice-cream-cone": IceCreamCone, "cup-soda": CupSoda, "glass-water": GlassWater, citrus: Citrus, beer: Beer, popcorn: Popcorn, cookie: Cookie,
  sparkles: Sparkles, scroll: Scroll, "washing-machine": WashingMachine, "spray-can": SprayCan, sandwich: Sandwich, donut: Donut, croissant: Croissant,
  // Ampliación para el catálogo de un market de barrio
  "shopping-basket": ShoppingBasket, nut: Nut, lollipop: Lollipop, "cooking-pot": CookingPot, "egg-fried": EggFried, "ice-cream-bowl": IceCreamBowl,
  popsicle: Popsicle, wine: Wine, "bottle-wine": BottleWine, "cake-slice": CakeSlice, pizza: Pizza, hamburger: Hamburger, apple: Apple,
  banana: Banana, carrot: Carrot, cherry: Cherry, grape: Grape, leaf: Leaf, sprout: Sprout, beef: Beef, drumstick: Drumstick, ham: Ham,
  fish: Fish, snowflake: Snowflake, bath: Bath, toothbrush: Toothbrush, "brush-cleaning": BrushCleaning, droplets: Droplets, pill: Pill,
  bandage: Bandage, baby: Baby, "paw-print": PawPrint, flame: Flame, battery: Battery, lightbulb: Lightbulb, cigarette: Cigarette,
  ticket: Ticket, newspaper: Newspaper, pencil: Pencil, gift: Gift, tag: Tag,
  // Categorías de gastos y pagos a proveedores
  zap: Zap, house: House, truck: Truck, "shopping-bag": ShoppingBag, "hand-coins": HandCoins, wrench: Wrench,
  "triangle-alert": TriangleAlert, receipt: ReceiptText, factory: Factory,
};
export type IconName = keyof typeof MAP;
// Todo ícono del catálogo (dominio) debe tener dibujo aquí: falla la compilación si falta alguno
const _catalogCovered: Record<CatalogIcon, unknown> = MAP;
void _catalogCovered;
export const isIconName = (n: string): n is IconName => Object.hasOwn(MAP, n);

/** Íconos que se ofrecen en el selector de productos y categorías (los de métodos de pago quedan fuera). */
export const PRODUCT_ICONS: readonly { name: CatalogIcon; label: string }[] = [
  { name: "package", label: "Paquete" }, { name: "shopping-basket", label: "Canasta" }, { name: "wheat", label: "Granos" },
  { name: "bean", label: "Fríjol" }, { name: "nut", label: "Maní y nueces" }, { name: "droplet", label: "Aceite" },
  { name: "candy", label: "Dulce" }, { name: "lollipop", label: "Bombón" }, { name: "salad", label: "Condimentos" },
  { name: "soup", label: "Pasta y sopas" }, { name: "cooking-pot", label: "Olla" }, { name: "coffee", label: "Café" },
  { name: "milk", label: "Leche" }, { name: "egg", label: "Huevos" }, { name: "egg-fried", label: "Huevo frito" },
  { name: "cheese", label: "Queso" }, { name: "ice-cream-cone", label: "Helado" }, { name: "ice-cream-bowl", label: "Postre" },
  { name: "popsicle", label: "Paleta" }, { name: "cup-soda", label: "Gaseosa" }, { name: "glass-water", label: "Agua" },
  { name: "citrus", label: "Jugo" }, { name: "beer", label: "Cerveza" }, { name: "wine", label: "Vino" },
  { name: "bottle-wine", label: "Licor" }, { name: "popcorn", label: "Paquete snack" }, { name: "cookie", label: "Galletas" },
  { name: "cake-slice", label: "Ponqué" }, { name: "sandwich", label: "Pan tajado" }, { name: "croissant", label: "Panadería" },
  { name: "donut", label: "Rosquilla" }, { name: "pizza", label: "Pizza" }, { name: "hamburger", label: "Comidas rápidas" },
  { name: "apple", label: "Fruta" }, { name: "banana", label: "Banano" }, { name: "cherry", label: "Frutos rojos" },
  { name: "grape", label: "Uvas" }, { name: "carrot", label: "Verduras" }, { name: "leaf", label: "Hierbas" },
  { name: "sprout", label: "Granos frescos" }, { name: "beef", label: "Carne" }, { name: "drumstick", label: "Pollo" },
  { name: "ham", label: "Embutidos" }, { name: "fish", label: "Pescado y atún" }, { name: "snowflake", label: "Congelados" },
  { name: "sparkles", label: "Jabón" }, { name: "spray-can", label: "Aerosol" }, { name: "washing-machine", label: "Detergente" },
  { name: "brush-cleaning", label: "Limpieza" }, { name: "droplets", label: "Líquidos de aseo" }, { name: "scroll", label: "Papel higiénico" },
  { name: "bath", label: "Cuidado personal" }, { name: "toothbrush", label: "Higiene oral" }, { name: "baby", label: "Bebé" },
  { name: "pill", label: "Droguería" }, { name: "bandage", label: "Botiquín" }, { name: "paw-print", label: "Mascotas" },
  { name: "flame", label: "Fósforos y gas" }, { name: "battery", label: "Pilas" }, { name: "lightbulb", label: "Bombillos" },
  { name: "cigarette", label: "Cigarrillos" }, { name: "smartphone", label: "Recargas" }, { name: "ticket", label: "Chance y lotería" },
  { name: "newspaper", label: "Periódico" }, { name: "pencil", label: "Papelería" }, { name: "gift", label: "Regalos" },
  { name: "tag", label: "Varios" },
];

export function DynIcon({ name, ...p }: { name: string } & LucideProps) {
  const I = MAP[name as keyof typeof MAP] ?? Package;
  return <I {...p} />;
}

/** Colores del sistema (paleta iOS). Clases estáticas para que Tailwind las genere. */
export const TINT = {
  blue: { tile: "bg-[#007aff]/10 text-[#007aff]", solid: "bg-[#007aff]", ring: "ring-[#007aff]" },
  green: { tile: "bg-[#34c759]/12 text-[#248a3d]", solid: "bg-[#34c759]", ring: "ring-[#34c759]" },
  red: { tile: "bg-[#ff3b30]/10 text-[#d70015]", solid: "bg-[#ff3b30]", ring: "ring-[#ff3b30]" },
  orange: { tile: "bg-[#ff9500]/12 text-[#c93400]", solid: "bg-[#ff9500]", ring: "ring-[#ff9500]" },
  amber: { tile: "bg-[#ffcc00]/18 text-[#a05a00]", solid: "bg-[#ffb800]", ring: "ring-[#ffb800]" },
  pink: { tile: "bg-[#ff2d55]/10 text-[#d30f45]", solid: "bg-[#ff2d55]", ring: "ring-[#ff2d55]" },
  purple: { tile: "bg-[#af52de]/12 text-[#8944ab]", solid: "bg-[#af52de]", ring: "ring-[#af52de]" },
  teal: { tile: "bg-[#30b0c7]/12 text-[#0071a4]", solid: "bg-[#30b0c7]", ring: "ring-[#30b0c7]" },
  indigo: { tile: "bg-[#5856d6]/10 text-[#3634a3]", solid: "bg-[#5856d6]", ring: "ring-[#5856d6]" },
  gray: { tile: "bg-black/[0.05] text-[#6e6e73]", solid: "bg-[#8e8e93]", ring: "ring-[#8e8e93]" },
} as const;
export type Tint = keyof typeof TINT;
// La paleta del dominio y TINT deben coincidir
const _paletteCovered: Record<CategoryColor, unknown> = TINT;
void _paletteCovered;
export const tint = (c: string) => TINT[(c in TINT ? c : "gray") as Tint];
export const isTint = (c: string): c is Tint => Object.hasOwn(TINT, c);
/** Nombres de la paleta para el selector de color de categorías. */
export const TINT_LABEL: Record<Tint, string> = {
  blue: "Azul", green: "Verde", red: "Rojo", orange: "Naranja", amber: "Amarillo", pink: "Rosado", purple: "Morado", teal: "Turquesa", indigo: "Índigo", gray: "Gris",
};

/** Cuadro de ícono redondeado con color, estilo app de iOS. */
export function IconTile({ name, color, size = "md", solid, className, image }: { name: string; color: string; size?: "sm" | "md" | "lg"; solid?: boolean; className?: string; image?: string | null }) {
  const t = tint(color);
  // Con foto del producto: la foto reemplaza al ícono, en el mismo tamaño
  if (image) {
    return (
      <span className={clsx("block shrink-0 overflow-hidden border border-line bg-white",
        size === "sm" && "size-7 rounded-[8px]", size === "md" && "size-10 rounded-[12px]", size === "lg" && "size-14 rounded-[16px]", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- foto servida por nuestra ruta, ya reducida */}
        <img src={image} alt="" loading="lazy" decoding="async" className="size-full object-contain" />
      </span>
    );
  }
  return (
    <span className={clsx("grid shrink-0 place-items-center", solid ? `${t.solid} text-white` : t.tile,
      size === "sm" && "size-7 rounded-[8px]", size === "md" && "size-10 rounded-[12px]", size === "lg" && "size-14 rounded-[16px]", className)}>
      <DynIcon name={name} className={clsx(size === "sm" ? "size-4" : size === "md" ? "size-5" : "size-7")} strokeWidth={size === "lg" ? 1.6 : 1.9} />
    </span>
  );
}
