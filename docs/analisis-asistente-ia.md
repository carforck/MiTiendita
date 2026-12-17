# Asistente con IA por voz o texto para MiTiendita — análisis de oportunidad

*Fecha: 2026-12-17. Documento de análisis: no cambia código de la app.*

**La pregunta:** ¿sería más práctico y rápido que el tendero, o cualquier persona, haga el ciclo de venta hablando o escribiendo? Por ejemplo: "dos leches Alquería y un pan tajado", "cóbrale con 20 mil", "fíale a doña Luz", "¿cuánto vendí hoy?", "agrega arroz Roa de 500 g a 3.200" o "registra un gasto de 15 mil en bolsas".

**Respuesta corta:** sí vale la pena, pero **no como reemplazo del escáner en la fila**. Vale como un **"ayudante" para tres cosas**:

1. lo que no tiene código de barras (pan, fruver, granel);
2. las preguntas del dueño ("¿cuánto me debe Pedro?", "¿qué se está agotando?");
3. el trabajo de trastienda: crear productos, registrar gastos y compras, también desde una foto de la factura.

Cuesta poco por tienda, unos 25.000–40.000 COP al mes con el diseño recomendado. Se puede empezar con un MVP de 3 a 4 semanas que funciona en Safari sin pagar reconocimiento de voz, gracias al micrófono del teclado del celular.

---

## 1. Mercado: ¿quién lo hace hoy?

### Colombia y Latinoamérica

| Producto | ¿Tiene voz o IA conversacional? | Qué hace | Fuente |
|---|---|---|---|
| **Alegra** (Colombia) | **Sí, el más avanzado.** "Alegra Bot", un agente conectado a los registros de la empresa. | Consulta ventas, cartera, gastos e inventario. Factura por voz, y en México por WhatsApp con un audio o una foto. En Colombia se abre por lista de espera. | [Enter.co – agente de IA de Alegra](https://www.enter.co/?p=587739), [Enter.co – ¿un bot lleva las cuentas?](https://www.enter.co/?p=589912), [Valora Analitik](https://www.valoraanalitik.com/entrevista-alegra-inteligencia-artificial/), [Blog Alegra CR](https://blog.alegra.com/costa-rica/alegra-ia-negocio-automatizado/) |
| **Treinta** (Colombia) | No encontré evidencia de voz ni de IA para registrar ventas. | POS móvil y web, ventas y gastos, inventario, crédito para tenderos. | [App Store](https://apps.apple.com/us/app/-/id1644703591), [La República](https://www.larepublica.co/finanzas/queremos-ser-la-super-app-de-referencia-para-los-micronegocios-de-america-latina-3404790) |
| **Siigo** | No encontré un asistente de voz en su POS. | Contabilidad, facturación, POS. | [Comparativo publicado por Alegra (fuente interesada)](https://blog.alegra.com/colombia/alegra-vs-siigo-colombia/) |
| **Yalo** (WhatsApp) | IA por WhatsApp **para las marcas** (por ejemplo Coca-Cola), no para la gestión interna de la tienda. | Pedidos del tendero al proveedor y recomendaciones de compra; dice llegar a más de 1,6 millones de tiendas. | [Portafolio – Yalo](https://www.portafolio.co/innovacion/yalo-la-plataforma-que-le-apuesta-a-la-digitalizacion-de-las-tiendas-de-barrio-587881), [Portafolio – IA y ventas](https://www.portafolio.co/negocios/empresas/la-ia-tambien-se-esta-usando-para-fortalecer-ventas-en-las-empresas-dice-la-startup-yalo-608153) |
| **Yupi** | Digitaliza tiendas de barrio por WhatsApp. | Según Fenalco, el 64 % de los tenderos usa WhatsApp. | [Impacto TIC](https://impactotic.co/noticias-tic/yupi-y-la-digitalizacion-de-las-tiendas-de-barrio-en-colombia/) |

**Hueco de mercado:** no encontré un POS colombiano para tiendas de barrio que deje **vender, fiar y consultar por voz o texto dentro del propio POS**. Alegra es lo más cercano, pero apunta a pymes con contabilidad, no al mostrador del tendero.

### Global

| Producto | Qué hace con voz o IA | Lección | Fuente |
|---|---|---|---|
| **Square AI** | Asistente conversacional en el panel, con voz en la app móvil del dueño. Responde preguntas del negocio, sin costo adicional en Reino Unido y Canadá. Aparte, ofrece pedidos por voz **telefónicos** para restaurantes. | La voz se usa para **consultar el negocio**, no para registrar en el mostrador. | [Square AI](https://squareup.com/us/en/press/square-releases-ai), [Square AI Canadá](https://squareup.com/ca/en/press/square-ai), [TechCrunch](https://techcrunch.com/2025/10/08/square-launches-ai-voice-ordering-and-an-integrated-bitcoin-solution-for-merchants/), [Ayuda Square](https://squareup.com/help/us/en/article/8568) |
| **Shopify Sidekick** | Modo voz desde 2025 (escritorio, móvil y Apple Watch). Navega el admin, busca recursos, da analítica y ejecuta acciones. | Igual: es para **administrar**, no para cobrar en caja. | [Changelog Shopify](https://changelog.shopify.com/posts/voice-mode-is-now-available-in-sidekick), [Ayuda Shopify](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/voice-and-screenshare) |
| **Loyverse** | No encontré funciones de voz ni de IA. | — | — |
| **India (kirana):** Vyapar, Khatabook, OkCredit, Dukaan AI | Hay apps con "voice entry" y facturación por voz en hindi o inglés. Las fuentes son de terceros y no están verificadas. | Es el mercado más parecido al nuestro (tienda de barrio con fiado o *udhaar*). La voz aparece como **entrada rápida del cuaderno**. | [Comparativo kirana 2026](https://thekedarai.pages.dev/articles/digital-billing-for-kirana-khatabook-vyapar-okcredit/), [Dukaan AI](https://dev.to/humeshdeshmukh/best-ai-khata-app-for-kirana-stores-in-india-2026-dukaan-ai-review-408a) |

### Qué fracasó

- **McDonald's + IBM (2021–2024):** pedidos por voz en el autoservicio de unos 100 locales. Se canceló en 2024 tras errores virales: agregaba productos que nadie pidió y multiplicaba cantidades. ([CBS](https://www.cbsnews.com/news/mcdonalds-ends-ai-drive-thru-ordering), [Fortune](https://fortune.com/2024/06/17/mcdonalds-ai-order-taking-drive-thru-ends/), [Al Jazeera](https://www.aljazeera.com/economy/2024/6/19/mcdonalds-scrap-ai-pilot-at-drive-through-outlets-after-order-mix-ups))
  - **Lección:** con ruido, la voz que **ejecuta sin confirmación visual** se equivoca en cantidades, y cada error es dinero.

### Qué funciona

- Voz o chat para **preguntar al negocio** (Square y Shopify).
- **Factura o registro por audio o foto** en tareas no urgentes (Alegra).
- Siempre con la pantalla mostrando lo entendido antes de ejecutar.

---

## 2. Dónde sí aporta y dónde no

### Frente al escáner, el toque y el teclado

| Situación | Hoy en MiTiendita | Con voz o texto | ¿Gana la IA? |
|---|---|---|---|
| Producto con código, fila de clientes | Pistola o cámara: alrededor de 1 a 2 s por ítem | Hablar (2 a 3 s) + transcribir (0,5 a 1 s) + interpretar (1 a 2 s) + mirar que esté bien | **No.** El escáner es más rápido y no falla con ruido. |
| Pan, fruver, granel, sin código | Buscar, tocar, cantidad o "venta rápida por monto" (F3): unos 5 a 10 s | "tres panes de 500 y una libra de tomate": unos 4 a 5 s, varios ítems de una vez | **Sí, moderado.** Sobre todo si dice varios ítems seguidos o tiene las manos ocupadas. |
| Cobrar ("cóbrale con 20 mil") | F9 + tocar el billete de 20.000 (2 toques) | Igual de rápido, pero hay que confirmar | **Empate.** No vale la pena por velocidad; solo sirve en flujo de voz continuo. |
| Fiar ("fíale a doña Luz") | Buscar el cliente (F4) y elegir fiado | Encuentra a "doña Luz" por apodo o nombre, muestra el cupo y pide confirmar | **Leve.** Útil si hay muchos clientes con nombres parecidos. |
| Consultas del dueño ("¿cuánto vendí hoy?", "¿cuánto me debe Pedro?", "¿qué se está agotando?", "¿cuánto fié esta semana?") | Navegar al tablero o al módulo de fiado y leer | Respuesta directa en 3 a 5 s, también desde el celular fuera de la tienda | **Sí, alto.** Es el caso más valorado en el mercado. |
| Crear producto ("arroz Roa 500 g a 3.200") | Formulario con unos 6 campos | Llena el borrador; el usuario solo revisa y guarda | **Sí, alto en la puesta en marcha** (cargar cientos de productos), bajo en el día a día. |
| Inventario dictado ("llegaron 24 Alquería") | Módulo de compras | Arma el borrador de la compra | **Sí, medio.** |
| Gasto ("15 mil en bolsas") | Formulario de gasto | Borrador del gasto con categoría | **Sí, medio** (frecuencia baja, pero hoy da pereza registrarlos). |
| Foto de la factura del proveedor | Digitar línea por línea | Extrae ítems, cantidades y costos a un borrador de compra | **Sí, alto en ahorro de tiempo** (de 10 a 20 min a 2 min), con revisión obligatoria. |

### Ruido del mostrador

La radio, la nevera, la calle y los clientes hablando hacen fallar el reconocimiento. Por eso:

- se usa **pulsar para hablar** (mantener presionado un botón), nunca un micrófono siempre abierto;
- se muestra el texto entendido;
- siempre está la alternativa de **escribir**. El mismo asistente sirve por texto, con abreviaturas tipo "2 leche alq".

### Clasificación por impacto y frecuencia

| Caso de uso | Frecuencia | Impacto | Prioridad |
|---|---|---|---|
| Consultas del dueño (ventas, fiado, agotados, caja) | Alta (varias al día) | Alto | **MVP** |
| Agregar al carrito productos sin código o varios ítems dictados | Alta | Medio | **MVP** |
| Registrar gasto por voz o texto | Media (diaria) | Medio | **MVP** |
| Fiar o abonar por voz (con confirmación) | Media | Medio | Fase 2 |
| Crear o editar producto dictado | Baja, alta al inicio | Alto al inicio | Fase 2 |
| Foto de factura → borrador de compra | Semanal | Alto | Fase 2 (premium) |
| Cobrar por voz | Alta | Bajo (los botones ya son rápidos) | Solo como atajo; siempre confirma |
| Anular o devolver por voz | Baja | Riesgo alto | **No** (solo navega a la pantalla) |
| Agregar por voz productos con código en la fila | Alta | Negativo (más lento que escanear) | **No** |

---

## 3. Riesgos y cómo controlarlos

1. **Errores en montos y cantidades** (la lección de McDonald's). Por ejemplo, "dos mil" contra "dos de mil" o "una libra" contra "un litro".
   - El asistente **nunca cobra directo**: arma el carrito y la pantalla lo muestra resaltado.
   - Los precios salen siempre de la base de datos, nunca del modelo.
   - Cantidades mayores a 20 o montos que no cuadran piden confirmación.
2. **Confirmaciones.** Cobrar, fiar, abonar, registrar gastos y crear productos quedan como **borrador hasta un toque de confirmación**.
   - Fiar sobre el cupo sigue requiriendo el **PIN del admin**, igual que hoy. El cupo de cada cliente lo define el admin y el asistente no puede cambiarlo.
   - Anular nunca se hace por voz.
3. **Permisos por rol.** El asistente actúa **con la sesión del usuario** y llama a las mismas funciones del servidor que ya validan permisos: `checkout`, `registerCreditPayment`, `createExpense`, `createProduct`, `dashboard`, `listReceivables`.
   - Un cajero que pregunte "¿cuánto vendió la tienda este mes?" recibe "no tienes permiso", porque no tiene `report.view`.
   - Las herramientas que se le ofrecen al modelo se filtran según el rol (`ROLE_PERMISSIONS`).
4. **Privacidad (Ley 1581 de 2012).** Los nombres, deudas y teléfonos de clientes son datos personales. Enviarlos a un proveedor de IA en EE. UU. es una transmisión internacional a un encargado del tratamiento. Medidas:
   - contrato o anexo de tratamiento con el proveedor, alineado con las cláusulas modelo de la [Circular Externa 003 de 2025 de la SIC](https://sedeelectronica.sic.gov.co/sites/default/files/normativa/Circular%20Externa%20003%20de%202025.pdf);
   - mencionarlo en la política de tratamiento de datos de MiTiendita;
   - **minimizar lo que se envía**: el modelo recibe solo un identificador y el nombre corto del cliente; nunca cédula ni teléfono;
   - no guardar audios;
   - revisar la retención de datos del proveedor.

   Referencias: [texto de la Ley 1581](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981), [Decreto 1377 de 2013](https://www.cancilleria.gov.co/sites/default/files/Normograma/docs/pdf/decreto_1377_2013.pdf). Conviene que un abogado lo valide antes de vender la función.
5. **Acentos y jerga colombiana.** "Una Pola", "un tinto", "media de huevos", "una libra", "una bolsa de leche", "deme", "lucas", "mil pesitos"…
   - Se resuelve con un **diccionario de sinónimos por tienda** (alias de producto) y un buscador difuso en el servidor.
   - Los modelos de lenguaje actuales entienden bien el español coloquial. El punto débil es la transcripción de voz con ruido, que hay que medir con audios reales.
6. **Sin internet.** El asistente **no funciona sin conexión**, y la venta normal con escáner y toque debe seguir funcionando igual.
   - El asistente es un "plus", nunca un camino obligatorio.
   - Sin red, el botón se desactiva con un aviso.
7. **Safari / iPhone.** El reconocimiento de voz del navegador (`webkitSpeechRecognition`) es parcial en Safari, depende de Siri y **no funciona en apps web agregadas a la pantalla de inicio**. ([caniuse](https://caniuse.com/speech-recognition), [MDN](https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API))
   - Solución del MVP: un campo de texto donde el usuario usa **el micrófono del teclado** del iPhone o Android. Funciona en Safari, es gratis y entiende bien el español.
   - Fase 2: grabar el audio con MediaRecorder (soportado en Safari) y transcribirlo en el servidor.
8. **Costo descontrolado.** Se limita la cantidad de comandos por tienda al día con el limitador de peticiones que ya existe (`rate-limit.ts`) y se miden los tokens de cada petición.

---

## 4. Arquitectura recomendada (alto nivel)

```
[Botón "Ayudante" en Vender / Tablero]
   │  texto (teclado o micrófono del teclado)   ─ MVP
   │  audio (pulsar para hablar) → transcripción en servidor ─ Fase 2
   ▼
[API /api/asistente]  ← sesión del usuario, rol, tienda
   │ 1. Intérprete rápido sin IA (reglas): "2 leche alq", "cobrar 20000"
   │ 2. Si no lo entiende → LLM con tool use
   ▼
[Claude (Haiku 5.5; Sonnet 5.5 solo para casos difíciles o fotos de factura)]
   │ llama herramientas, nunca la base de datos directamente
   ▼
[Herramientas = funciones del servidor que ya existen, con permisos]
   buscar_producto → products (búsqueda difusa + alias)
   agregar_al_carrito / quitar → estado del carrito en el cliente (no toca la BD)
   preparar_cobro / preparar_fiado → abre el diálogo de pago ya lleno; el usuario confirma
   consultar_ventas → reports.dashboard / dashboardRange
   consultar_fiado → credit.creditAccount / receivablesSummary
   productos_por_agotarse → reports.lowStockAndCash
   borrador_gasto → expenses.createExpense (pendiente de revisión, como hoy)
   borrador_producto / borrador_compra → formularios prellenados
```

**Principios:**

- **El modelo propone y el servidor dispone.** Cada herramienta valida permisos y datos como si viniera de un clic. Lo que mueve dinero (cobrar, fiar, abonar) solo **prepara la pantalla**, y el humano confirma.
- **Sin catálogo completo en el prompt.** El modelo busca con `buscar_producto`, así el costo no crece con el número de productos.
- El prompt del sistema y las definiciones de herramientas se mantienen fijos para aprovechar la **caché de prompts**, que abarata la entrada repetida.
- Un **intérprete por reglas** resuelve gratis y al instante los comandos simples ("3 pan", "cobrar 20 mil"). La IA queda para lo ambiguo y las preguntas.
- **Modelo:** Claude Haiku 5.5 (`claude-haiku-5-5`) para comandos y consultas. Escalar a Claude Sonnet 5.5 (`claude-sonnet-5-5`) solo para fotos de factura o preguntas complejas.
  - Claude no recibe audio: la voz pasa primero por el teclado del celular o por un servicio de transcripción.
  - Antes de lanzar, medir la precisión con un set de prueba de 100 a 200 frases reales de tenderos.

### Costo estimado por tienda al mes

**Supuestos** (uso típico pedido):

- 100 ventas al día, de las cuales el 30 % es por voz: 30 ventas, cada una con unos 2,5 comandos (ítems + cobro), o sea unos **2.250 comandos al mes**;
- 20 consultas al día, unas **600 al mes**;
- 30 días al mes y un dólar a unos 4.000 COP (ajustar a la tasa del día).

**Precios vigentes (USD por millón de tokens, tabla de la API a 2026-11):**

| Modelo | Entrada | Salida | Lectura de caché |
|---|---|---|---|
| Haiku 5.5 | 0,10 | 0,50 | — |
| Sonnet 5.5 | 2,00 | 10,00 | 0,10 |

**Tamaño estimado de cada petición:**

- un comando de venta: unas 2 vueltas del modelo, unos 8.000 tokens de entrada (prompt más herramientas) y unos 600 de salida;
- una consulta: unos 15.000 tokens de entrada y unos 1.000 de salida.

| Concepto | Solo Haiku 5.5 | Solo Sonnet 5.5 (con caché) | **Recomendado: reglas + Haiku, 10 % a Sonnet** |
|---|---|---|---|
| Comandos de venta (2.250) | unos US$2,5 | unos US$25 | unos US$1,5 (la mitad la resuelven las reglas) |
| Consultas (600) | unos US$1,2 | unos US$12 | unos US$2,5 |
| Fotos de factura (30, Sonnet) | — | unos US$0,8 | unos US$0,8 |
| Transcripción de voz | US$0 en MVP (teclado). Fase 2: unos 240 min × US$0,003–0,006 = US$0,7–1,5 | ídem | US$0–1,5 |
| **Total al mes** | **unos US$4–5 (16.000–20.000 COP)** | **unos US$38–40 (150.000–160.000 COP)** | **unos US$5–7 (20.000–28.000 COP)** |

Fuentes de precios de transcripción: [Deepgram](https://www.deepgram.com/pricing), [comparativo 2026](https://resources.rework.com/tools/ai-data-infra/best-speech-to-text-apis-2026). Hay que verificarlos antes de contratar.

**Lectura del costo:**

- Con Sonnet para todo, la IA costaría **más que la suscripción completa** de la competencia (28.750 a 79.900 COP). Por eso se recomienda reglas + Haiku.
- Con el diseño recomendado, el costo de IA es de unos **20.000 a 28.000 COP por tienda al mes** para una tienda de uso intenso. Una tienda pequeña (30 ventas al día) quedaría por debajo de 10.000 COP.
- Con un margen sano, la función justifica un **recargo de 20.000 a 30.000 COP** sobre el plan base, o un plan "Pro con Ayudante" de unos **79.900 a 99.900 COP**, con un tope de comandos al día.
- Los consumos son estimaciones: hay que medir tokens reales en el piloto.

---

## 5. Recomendación

**¿Vale la pena?** Sí, como diferenciador. Ningún POS de tienda de barrio en Colombia lo ofrece dentro del mostrador. Hay que venderlo con la promesa correcta:

> "Pregúntale a tu tienda y registra lo que no tiene código, hablando o escribiendo."

Y **no** con "deja el escáner". La venta rápida sigue siendo escáner + atajos.

**¿Premium?** Sí:

- **Plan base:** sin asistente, o con unas 10 consultas al día de prueba para enganchar.
- **Plan Pro:** asistente completo, más foto de factura y alta masiva de productos.

### MVP para probar con 5 a 10 tiendas reales

**Incluir:**

1. Botón "Ayudante" en **Vender** y en el **Tablero**: un campo de texto donde el usuario escribe o usa el micrófono del teclado. Funciona en Safari, Chrome y Android sin costo de transcripción.
2. Intérprete por reglas para "N producto" y "cobrar X", más Claude Haiku 5.5 con unas 7 herramientas:
   - `buscar_producto`
   - `agregar_al_carrito`
   - `preparar_cobro`
   - `consultar_ventas`
   - `consultar_fiado`
   - `productos_por_agotarse`
   - `borrador_gasto`
3. Alias de productos por tienda ("pola" → la cerveza que corresponda), editables por el admin.
4. Todo lo que mueve dinero queda como borrador más confirmación. El fiado sobre el cupo pide el PIN del admin, como hoy.
5. Registro de cada comando: texto, herramientas llamadas, si el usuario confirmó o corrigió, tiempo y tokens. No se guarda audio.

**No incluir todavía:**

- voz con micrófono siempre abierto;
- transcripción en servidor;
- anular o devolver;
- fiar y abonar por voz;
- foto de factura;
- WhatsApp;
- modo sin conexión.

**Cómo medir si sirve (4 semanas de piloto):**

| Métrica | Meta para seguir |
|---|---|
| Tiempo por venta de ítems **sin código**, con y sin asistente (cronómetro en la app) | Al menos 30 % más rápido |
| Tasa de error: comandos que el usuario corrige o cancela tras ver el borrador | Menos de 10 % |
| Errores que llegaron a cobrarse (devoluciones o ajustes ligados a un comando) | Cerca de 0 |
| Adopción: tiendas que lo usan 3 o más días por semana en la semana 4 | 50 % o más |
| Consultas del dueño por semana | Crecientes |
| Costo real de IA por tienda | 10.000 COP o menos al mes para una tienda típica |

**Esfuerzo estimado** (1 desarrollador):

| Bloque | Tiempo |
|---|---|
| Endpoint del asistente + herramientas que envuelven funciones existentes, con permisos | 1 semana |
| Interfaz en Vender y Tablero: borradores, confirmaciones, alias | 1 semana |
| Intérprete por reglas, set de prueba de 150 frases colombianas, ajuste de prompts, límites de uso y registro | 1 a 1,5 semanas |
| Política de datos y contrato con el proveedor (paralelo, con un abogado) | — |
| **Total MVP** | **3 a 4 semanas**, más 4 semanas de piloto |
| Fase 2 (voz con transcripción en servidor, foto de factura, fiar y abonar por voz, alta masiva de productos) | 3 a 4 semanas más |

---

### Fuentes principales

- Alegra: https://www.enter.co/?p=587739 · https://www.valoraanalitik.com/entrevista-alegra-inteligencia-artificial/
- Square AI: https://squareup.com/us/en/press/square-releases-ai · https://techcrunch.com/2025/10/08/square-launches-ai-voice-ordering-and-an-integrated-bitcoin-solution-for-merchants/
- Shopify Sidekick voz: https://changelog.shopify.com/posts/voice-mode-is-now-available-in-sidekick
- McDonald's/IBM: https://fortune.com/2024/06/17/mcdonalds-ai-order-taking-drive-thru-ends/
- Yalo / tiendas y WhatsApp: https://www.portafolio.co/innovacion/yalo-la-plataforma-que-le-apuesta-a-la-digitalizacion-de-las-tiendas-de-barrio-587881 · https://impactotic.co/noticias-tic/yupi-y-la-digitalizacion-de-las-tiendas-de-barrio-en-colombia/
- Kirana (India): https://thekedarai.pages.dev/articles/digital-billing-for-kirana-khatabook-vyapar-okcredit/
- Web Speech en Safari: https://caniuse.com/speech-recognition
- Transcripción de voz: https://www.deepgram.com/pricing · https://resources.rework.com/tools/ai-data-infra/best-speech-to-text-apis-2026
- Ley 1581 y SIC: https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981 · https://sedeelectronica.sic.gov.co/sites/default/files/normativa/Circular%20Externa%20003%20de%202025.pdf

*Nota: varias fuentes de mercado son comunicados o blogs de las propias empresas. Los precios de la competencia y de los proveedores de voz deben verificarse antes de decidir.*
