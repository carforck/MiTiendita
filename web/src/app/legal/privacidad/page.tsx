import { LegalShell } from "../legal-shell";

export const metadata = { title: "Política de tratamiento de datos personales" };

export default function PrivacidadPage() {
  return (
    <LegalShell title="Política de tratamiento de datos personales" updated="14 de diciembre de 2026">
      <p>
        Esta política describe cómo MiTiendita trata los datos personales de las personas que usan la plataforma y de los clientes
        de las tiendas que la usan, en cumplimiento de la Ley Estatutaria 1581 de 2012, el Decreto 1377 de 2013 (compilado en el
        Decreto 1074 de 2015) y demás normas colombianas sobre protección de datos personales.
      </p>

      <h2>1. Responsable del tratamiento</h2>
      <p>[Razón social], NIT [número], domicilio en [ciudad], dirección [dirección], correo [correo de contacto], teléfono [teléfono].</p>
      <p>
        Cuando una tienda registra en MiTiendita datos de sus propios clientes, proveedores o empleados, esa tienda es la
        responsable de esos datos y MiTiendita actúa como encargado del tratamiento, siguiendo sus instrucciones.
      </p>

      <h2>2. Datos que tratamos</h2>
      <ul>
        <li>Usuarios de la plataforma: nombre, correo, rol y registros de actividad (inicios de sesión y acciones en el sistema).</li>
        <li>Clientes de la tienda (opcional): nombre, documento de identidad, celular, correo e historial de compras.</li>
        <li>Proveedores: nombre, empresa, teléfono, correo y compras realizadas.</li>
        <li>Soportes adjuntos, como fotos de facturas o recibos de gastos.</li>
      </ul>
      <p>No tratamos datos sensibles ni datos de niños, niñas o adolescentes.</p>

      <h2>3. Finalidades</h2>
      <ul>
        <li>Prestar el servicio de punto de venta, inventario, caja y reportes.</li>
        <li>Identificar a los usuarios, controlar accesos por rol y mantener una auditoría de las operaciones.</li>
        <li>Asociar ventas a clientes cuando la tienda lo decida (historial de compras).</li>
        <li>Dar soporte técnico, atender solicitudes y enviar avisos sobre el servicio.</li>
        <li>Cumplir obligaciones legales, contables y tributarias.</li>
      </ul>

      <h2>4. Derechos de los titulares</h2>
      <p>Como titular de datos personales tienes derecho a:</p>
      <ul>
        <li>Conocer, actualizar y rectificar tus datos.</li>
        <li>Pedir prueba de la autorización que diste para el tratamiento.</li>
        <li>Ser informado sobre el uso que se les da a tus datos.</li>
        <li>Presentar quejas ante la Superintendencia de Industria y Comercio (SIC).</li>
        <li>Revocar la autorización o pedir que se supriman tus datos, cuando no exista un deber legal o contractual de conservarlos.</li>
        <li>Acceder gratis a tus datos personales.</li>
      </ul>

      <h2>5. Consultas y reclamos</h2>
      <p>
        Puedes escribir a [correo de contacto]. Las consultas se responden en máximo diez (10) días hábiles y los reclamos en máximo
        quince (15) días hábiles, prorrogables en los términos de la ley. Indica tu nombre, documento, la solicitud y un medio de contacto.
      </p>

      <h2>6. Seguridad</h2>
      <p>
        Aplicamos medidas como contraseñas cifradas, sesiones con vencimiento, permisos por rol, registro de auditoría y conexiones
        cifradas. Ningún sistema es infalible; si detectamos un incidente que afecte tus datos te informaremos según la ley.
      </p>

      <h2>7. Transferencia y transmisión</h2>
      <p>
        Los datos pueden alojarse en proveedores de infraestructura en la nube, incluso fuera de Colombia, que actúan como encargados
        y deben ofrecer niveles adecuados de protección: [listar proveedores, p. ej. hosting y base de datos].
      </p>

      <h2>8. Vigencia</h2>
      <p>
        Esta política rige desde su publicación. Los datos se conservan mientras dure la relación con la tienda o el servicio y el tiempo
        que exijan las normas contables y tributarias. Los cambios importantes se avisarán en la plataforma.
      </p>
    </LegalShell>
  );
}
