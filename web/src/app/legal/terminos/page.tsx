import { LegalShell } from "../legal-shell";

export const metadata = { title: "Términos de uso" };

export default function TerminosPage() {
  return (
    <LegalShell title="Términos de uso" updated="14 de diciembre de 2026">
      <p>Estos términos regulan el uso de MiTiendita, software de punto de venta para tiendas, minimercados y markets, prestado por [Razón social], NIT [número].</p>
      <h2>1. El servicio</h2>
      <p>MiTiendita permite registrar ventas, manejar caja, inventario, compras, gastos y reportes. Funciones, límites y precios dependen del plan contratado: [describir planes y suscripción].</p>
      <h2>2. Cuentas y accesos</h2>
      <p>La tienda crea los usuarios y asigna sus roles. Cada usuario cuida su contraseña y responde por lo que se haga con su cuenta. Avísanos si sospechas un uso no autorizado.</p>
      <h2>3. Datos de la tienda</h2>
      <p>La información que la tienda registra le pertenece. La tratamos según la <a href="/legal/privacidad">Política de tratamiento de datos personales</a>. La tienda debe contar con la autorización de sus clientes para registrar sus datos.</p>
      <h2>4. Uso aceptable</h2>
      <p>No se permite usar la plataforma para actividades ilegales, intentar acceder a datos de otras tiendas ni afectar el funcionamiento del servicio.</p>
      <h2>5. Facturación electrónica</h2>
      <p>[Indicar si el servicio incluye o no la facturación electrónica ante la DIAN. Mientras no la incluya, los tiquetes que genera no reemplazan la factura electrónica cuando esta sea obligatoria.]</p>
      <h2>6. Disponibilidad y soporte</h2>
      <p>Buscamos que el servicio esté disponible de forma continua, pero puede haber mantenimientos o fallas. Soporte: [canal y horario].</p>
      <h2>7. Pagos y cancelación</h2>
      <p>[Condiciones de la suscripción: valor, periodicidad, medios de pago, renovación, cancelación y qué pasa con los datos al terminar.]</p>
      <h2>8. Responsabilidad</h2>
      <p>[Límites de responsabilidad según la ley colombiana y el Estatuto del Consumidor (Ley 1480 de 2011), cuando aplique.]</p>
      <h2>9. Ley aplicable</h2>
      <p>Estos términos se rigen por las leyes de la República de Colombia.</p>
    </LegalShell>
  );
}
