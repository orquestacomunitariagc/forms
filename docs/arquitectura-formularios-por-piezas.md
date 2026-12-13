# Arquitectura de Formularios por Piezas · OCGC

Documento de diseño, decisiones técnicas, catálogo de componentes reutilizables
y arquitectura limpia (*Clean Architecture*) para el motor modular de formularios
de la Orquesta y Coro de Gran Canaria.

---

## 1. Decisiones actuales y evolución futura

### 1.1. Base de datos (Supabase / PostgreSQL)

* **Decisión actual:** se mantiene una **tabla SQL independiente por cada
  formulario** (`respuestas_asistencia`, `respuestas_ensayos_tarde`,
  `inscripciones_coro_infantil`, `respuestas_tenores_bajos`).
  * *Ventajas:* columnas fuertemente tipadas, restricciones `CHECK` en BD,
    lectura directa en el *Table Editor* de Supabase y compatibilidad total con
    el panel de administración y los webhooks actuales.
  * *Limitación:* cada formulario nuevo requiere una migración SQL nueva.

* **Posible evolución futura (tabla única `JSONB`):**
  Cuando el constructor visual en `admin.html` permita crear formularios sin
  tocar código, convendrá migrar o complementar el almacenamiento con una tabla
  unificada (por ejemplo `respuestas_formularios`) con esta estructura base:

  | Columna | Tipo | Propósito |
  |---|---|---|
  | `id` | `uuid` (PK) | Identificador único del envío |
  | `form_slug` | `text` (indexado, FK a `form_settings.slug`) | **Identificador del formulario de origen**, para filtrar, agrupar y exportar respuestas por convocatoria |
  | `created_at` | `timestamptz` | Fecha y hora de envío |
  | `answers` | `jsonb` | Mapa clave-valor con las respuestas de cada pieza |
  | `token_used` | `text` *(opcional)* | Token de grupo o nominal utilizado en el gatekeeper |

  *Comparativa resumida:*

  | Criterio | Tabla por formulario (Actual) | Tabla única `JSONB` (Futuro) |
  |---|---|---|
  | Alta de nuevo formulario | Requiere migración SQL | Inmediata, sin SQL nuevo |
  | Tipado y constraints SQL | Nativo por columna | Validación en frontend / Edge Function |
  | Constructor visual sin código | No viable directamente | Imprescindible |
  | Filtrado por formulario | Por nombre de tabla | Por columna indexada `form_slug` |

---

### 1.2. Stack tecnológico

* **Decisión actual:** **JavaScript modular nativo (ES Modules)** + HTML/CSS
  estático, sin bundler ni framework externo, servido con `serve` en local y
  empaquetado con `scripts/build-site.mjs` hacia `_site/` en GitHub Pages.
  * *Ventajas:* cero complejidad de compilación, compatibilidad directa con
    `assets/form-gate.js`, `assets/forms-registry.js`, `assets/lib/validation.js`,
    tests unitarios con `node --test` y E2E con Playwright.

* **Posible evolución futura (`Vite + TypeScript / Framework`):**
  * Tendrá sentido migrar a `Vite + TypeScript` (con React, Preact o Svelte) si
    el **constructor visual de formularios** en `admin.html` crece hasta incluir
    arrastrar y soltar (*drag & drop*), vista previa en tiempo real, edición de
    árboles de condiciones complejos y gestión avanzada de estado.
  * *Estrategia de transición:* al definir los formularios como **esquemas
    JSON/JS declarativos puros** separados de la UI, ese mismo formato servirá
    sin cambios si en el futuro se sustituye el renderizador Vanilla JS por un
    framework.

---

## 2. Catálogo de piezas (análisis de los formularios actuales)

A partir del análisis de `asistencia/`, `ensayos_tarde/`,
`coro_infantil_ocgc/`, `tenores_bajos/` y `registro/`, todas las pantallas se
descomponen en los siguientes tipos de piezas y reglas:

### 2.1. Piezas estructurales y de información

| Pieza (`type`) | Descripción | Dónde aparece hoy | Propiedades clave |
|---|---|---|---|
| `header` | Cabecera con logo OCGC, título, descripción opcional y lista de metadatos (lugar, fecha, horario) | Todos los formularios | `title`, `description`, `infoList[]` (`label`, `value`) |
| `section` | Agrupador visual numerado con título (`<h4>`) que contiene una o más piezas | `tenores_bajos`, `coro_infantil_ocgc`, `asistencia`, `ensayos_tarde` | `id`, `title`, `description`, `children[]`, `showIf` |
| `info_box` / `schedule_box` | Caja destacada solo informativa (horarios de ensayo, fechas propuestas, avisos) | `tenores_bajos` (`.schedule-box`), `ensayos_tarde` (`#infoDates`), `asistencia` | `title`, `items[]` (texto o `{ day, time }`), `variant` (`schedule`, `highlight`, `warning`) |
| `submit_footer` | Bloque final con contenedor de error (`role="alert"`) y botón de envío | Todos los formularios | `submitLabel`, `submittingLabel` |

### 2.2. Piezas de entrada básica

| Pieza (`type`) | Descripción | Dónde aparece hoy | Propiedades y validaciones |
|---|---|---|---|
| `short_text` | Campo de texto de una línea (`input[type="text"]`) | Todos los formularios | `name`, `column`, `label`, `placeholder`, `autocomplete`, `required`, `maxLength`, `clarification`, `validator` (`text`, `dniNie`, `username`) |
| `email` | Correo electrónico (`input[type="email"]`) | `tenores_bajos`, `coro_infantil_ocgc`, `registro` | `name`, `column`, `label`, `placeholder`, `required`, `confirmField`, `clarification` |
| `tel` | Teléfono (`input[type="tel"]`) | `tenores_bajos`, `coro_infantil_ocgc`, `registro` | `name`, `column`, `label`, `placeholder`, `required`, `minDigits` (9), `spanishPhoneCheck`, `clarification` |
| `dni` | Documento de identidad español (DNI o NIE) | `registro_coro_infantil`, `registro` | `name`, `column`, `label`, `placeholder`, `autocomplete`, `required`, `maxLength` (12), `clarification` |
| `date` | Selector de fecha (`input[type="date"]`) | `coro_infantil_ocgc`, `registro` | `name`, `column`, `label`, `required`, `max`, `minAge`, `maxAge`, `referenceDate`, `linkedAgeField` |
| `long_text` | Área de texto multilínea (`<textarea>`) | `tenores_bajos`, `coro_infantil_ocgc`, `asistencia` | `name`, `column`, `label`, `rows`, `maxLength`, `placeholder`, `required`, `clarification` |

### 2.3. Piezas de selección

| Pieza (`type`) | Descripción | Dónde aparece hoy | Variantes y propiedades |
|---|---|---|---|
| `single_choice` | Selección única (`radio` inline/apilado o `<select>`) | Todos los formularios | `layout` (`radio-inline`, `radio-stacked`, `select`), `options[]`, `placeholder`, `clarification` |
| `boolean_choice` | Pregunta binaria Sí / No que persiste `boolean` | `tenores_bajos`, `coro_infantil_ocgc` | `yesLabel`, `noLabel`, `yesValue`, `noValue` |
| `multiple_choice` | Selección múltiple con casillas (`checkbox`) | `asistencia` / futuros | `options[]`, `minSelected`, `maxSelected`, `exclusiveOption` |

### 2.4. Piezas de consentimiento, verificación y dominio OCGC

| Pieza (`type`) | Descripción | Dónde aparece hoy |
|---|---|---|
| `consent_checkbox` | Casilla obligatoria individual de autorización o RGPD | `tenores_bajos`, `coro_infantil_ocgc`, `registro` |
| `pdf_acknowledgement` | Modal con visor PDF (`PDF.js`) + descarga + checkbox de lectura | `asistencia` |
| `group_selector` | Selector de agrupación (`Orquesta`, `Coro`) con carga dinámica | `asistencia` |
| `absence_calendar` | Calendario multipanel (`Flatpickr`) con categorías de ensayo y días de ausencia | `asistencia` |
| `rehearsal_dates_choice` | Opciones mutuamente excluyentes a partir de fechas configuradas | `ensayos_tarde` |

### 2.5. Cómo funciona cada pieza

A continuación se detalla el comportamiento interno, la validación y el formato
de salida hacia la base de datos de cada componente del motor (`assets/form-builder/`):

1. **`header` (no guarda datos):**
   Se renderiza fuera del `<form>` como `<header class="form-header">`. Muestra el
   logo corporativo (`logoSrc`, por defecto `../assets/logo_OCGC.png`; `false` para
   ocultarlo), el título (`<h2>`), una descripción opcional y una lista destacada
   (`infoList`, cada elemento con `label` en negrita y `value`).

2. **`section` (contenedor estructural):**
   Crea un `<section class="form-section">` con título (`<h4>`), descripción
   opcional y sus piezas hijas (`children[]`). Si tiene `showIf`, al ocultarse
   desactiva (`disabled = true`) y limpia automáticamente todos los campos hijos
   para que no bloqueen `checkValidity()` ni envíen valores ocultos.

3. **`info_box` y `schedule_box` (no guardan datos):**
   Bloques puramente informativos. `schedule_box` (`variant: "schedule"`) usa el
   estilo gris lateral para horarios (`items` con `{ day, time }` o texto plano);
   `info_box` usa el recuadro dorado destacado (`fb-info-box`) para avisos.

4. **`short_text` (`input[type="text"]`):**
   Captura texto en una línea y recorta espacios al enviar (`trim()`). Si queda
   vacío (y es opcional), guarda `null` (o `""` si `nullIfEmpty: false`).
   Admite `maxLength` y validadores de dominio (`validator: "dniNie"`,
   `"username"` o `"required"`).

5. **`email` (`input[type="email"]`):**
   Valida formato de correo en el dominio (`validateEmail`) y, si se define
   `confirmField`, exige que coincida sin distinguir mayúsculas ni espacios.

6. **`tel` (`input[type="tel"]`, `inputmode="tel"`):**
   Acepta separadores habituales (`600 000 000`) y valida que tenga al menos
   `minDigits` dígitos numéricos (por defecto `9`).

7. **`dni` (`input[type="text"]` con `autocapitalize="characters"`):**
   Valida DNI (8 dígitos + letra de control) y NIE (`X`/`Y`/`Z` + 7 dígitos +
   letra) mediante `validateDniNie`. Si es opcional y se deja vacío, es válido;
   si se rellena, exige formato y letra correctos. Normaliza el valor al salir
   del campo y al guardar (`12345678-a` → `12345678A`).

8. **`date` (`input[type="date"]`):**
   Valida fechas reales `YYYY-MM-DD` (sin fechas futuras si `maxToday: true` y
   respetando `minAge`/`maxAge`). Si se configura `linkedAgeField` y
   `referenceDate`, al cambiar la fecha calcula automáticamente la edad cumplida
   en esa fecha de referencia y rellena el campo destino (por ejemplo, un
   desplegable `age`).

8. **`long_text` (`<textarea>`):**
   Entrada multilínea configurable con `rows` y `maxLength`. Muy habitual junto
   con `showIf` / `requiredIf` para justificaciones condicionales (si se oculta,
   se limpia y se guarda `null`).

9. **`single_choice` (selección única):**
   Soporta tres presentaciones mediante `layout`:
   - `radio-inline` (por defecto): botones de radio en fila adaptable.
   - `radio-stacked`: botones de radio apilados a ancho completo.
   - `select`: lista desplegable (`<select>`), compatible con `valueType: "number"`
     para guardar enteros (como la edad).
   Acepta opciones como strings (`["Tenor", "Bajo"]`) o como objetos
   (`[{ value, label }]`).

10. **`boolean_choice` (pregunta binaria Sí / No):**
    Renderiza dos opciones de radio (`yesLabel`/`noLabel`, valores internos
    `yesValue`/`noValue`, por defecto `"si"`/`"no"`). Al mapear el envío,
    convierte la respuesta automáticamente a un `boolean` SQL (`true`/`false`).

11. **`multiple_choice` (selección múltiple):**
    Renderiza casillas de verificación (`checkbox`). Controla mínimo y máximo de
    selección (`minSelected`, `maxSelected`). Si se indica `exclusiveOption`
    (por ejemplo `"Ninguna"`), marcar esa opción desmarca el resto, y marcar
    cualquier otra desmarca la opción exclusiva. Por defecto persiste los valores
    unidos por coma (`"A, B"`), o como array si `valueType: "array"`.

12. **`consent_checkbox` (autorización / RGPD):**
    Casilla individual obligatoria (`required: true`) con el texto legal en
    `text`. Guarda `boolean` (`true`/`false`).

13. **`pdf_acknowledgement` (lectura previa de documento):**
    Muestra un enlace al PDF (`pdfUrl`, `buttonLabel`) y una casilla de
    confirmación (`checkboxLabel`). Si `requireOpenFirst: true`, la casilla
    permanece deshabilitada hasta que el usuario hace clic en el enlace del PDF.
    Guarda `boolean` y suele combinarse con `showIf: { field: "...", truthy: true }`
    para desbloquear el resto del formulario.

14. **`group_selector` (selector de agrupación OCGC):**
    Especialización de `single_choice` (`radio-stacked` por defecto) pensada para
    elegir agrupación (`Orquesta`, `Coro`, etc.) y disparar reglas condicionales
    en secciones posteriores.

15. **`rehearsal_dates_choice` (fechas de ensayo puntuales):**
    Genera automáticamente opciones de radio mutuamente excluyentes a partir de
    `dates: [{ date, label }]`. Si `allowAllOption: true`, añade la opción de
    todas las fechas concatenadas; si `allowNoneOption: true`, añade la opción
    `"-"`.

16. **`absence_calendar` (calendario de ausencias):**
    Si `Flatpickr` está cargado en la página y se pasa `allowedDates` (array en
    formato `DD/MM/YYYY`), renderiza un calendario inline de selección múltiple
    habilitando únicamente las fechas de ensayo reales; si no hay `Flatpickr`,
    muestra un campo de texto compatible. Guarda las fechas seleccionadas
    separadas por coma (`"12/12/2026, 09/01/2027"`).

17. **`submit_footer` (pie de envío):**
    Renderiza el contenedor de errores (`role="alert"`) y el botón de envío. Al
    pulsarlo, el motor valida el esquema y los valores visibles, verifica que el
    formulario/token siga abierto en Supabase (`verifyBeforeSubmit`), inserta el
    payload mapeado y cierra el envío con `completeFormSubmission`
    (`window.location.replace('thank-you.html')` + bloqueo de retroceso). Si no
    se incluye explícitamente en `pieces`, el renderizador añade uno por defecto.

### 2.6. Reglas transversales

1. **Visibilidad y obligatoriedad condicional (`showIf`):** ocultar un bloque desactiva y omite sus campos del envío (`omitWhenHidden`).
2. **Control de acceso (`form-gate.js`):** validación de `published`, `access_type` y autocompletado nominal.
3. **Envío seguro (`completeFormSubmission`):** `verifyBeforeSubmit` + inserción + `window.location.replace('thank-you.html')` + bloqueo de retroceso.

---

## 3. Clean Architecture en `assets/form-builder/`

La implementación sigue estrictamente la regla de dependencia hacia el interior:

```text
assets/form-builder/
├── domain/                       # Entidades, reglas puras y contratos (0 deps de DOM/Supabase)
│   ├── piece-types.js            # Catálogo de piezas y validación de esquema
│   ├── thank-you-schema.js       # Validación de esquema de pantalla de confirmación
│   ├── conditions.js             # Evaluador puro de reglas showIf / requiredIf
│   ├── validation.js             # Validación pura de valores por pieza
│   └── payload-mapper.js         # Mapeo puro de respuestas a columnas SQL (o futuro JSONB)
├── application/                  # Casos de uso puros (dependen solo de domain + puertos)
│   └── submit-form.usecase.js    # Orquesta validación -> gate -> mapeo -> repositorio -> cierre
├── infrastructure/               # Adaptadores concretos hacia Supabase y form-gate.js
│   ├── supabase-form-repository.js
│   └── gate-adapter.js
├── presentation/                 # Adaptadores de UI (DOM, eventos, CSS)
│   ├── pieces/
│   │   ├── structural.js
│   │   ├── inputs.js
│   │   ├── choices.js
│   │   ├── consent-and-pdf.js
│   │   └── ocgc-domain.js
│   ├── form-renderer.js          # Renderizador y sincronización de estado/condicionales
│   ├── thank-you-renderer.js     # Renderizador modular de la pantalla de confirmación
│   └── form-builder.css
└── index.js                      # Fachada pública (`mountModularForm`, `mountThankYouPage`, etc.)
```

* **`domain/`** y **`application/`** no importan `window`, `document` ni `@supabase/supabase-js`, lo que permite probar toda la lógica de negocio con `node --test` en milisegundos.
* **`infrastructure/`** implementa los puertos (`repositoryPort` y `gatePort`) adaptando Supabase y `assets/form-gate.js`.
* **`presentation/`** traduce el esquema declarativo a DOM accesible y delega el envío al caso de uso `submitForm`.

---

## 4. Cómo añadir una pieza nueva al motor

Para mantener la separación de responsabilidades de **Clean Architecture**, al
incorporar un nuevo tipo de componente sigue este orden (de dentro hacia fuera):

### Paso 1. Dominio (`assets/form-builder/domain/`) — *sin DOM ni Supabase*

1. **Registrar el tipo en `domain/piece-types.js`:**
   - Añade la constante en `PIECE_TYPES` (por ejemplo, `MI_PIEZA: "mi_pieza"`).
   - Si **no** recoge datos de usuario (es solo visual o informativa), añádela a
     `NON_INPUT_TYPES`.
   - Si necesita propiedades obligatorias en el esquema (como `options` o una
     URL), valídalas dentro de `validateFormSchema(schema)`.

2. **Validación de valor en `domain/validation.js` (si es una pieza de entrada):**
   - Añade un bloque `if (piece.type === PIECE_TYPES.MI_PIEZA)` dentro de
     `validatePieceValue(piece, values)` devolviendo `{ valid: true }` o
     `{ valid: false, message: "..." }`.

3. **Mapeo de salida en `domain/payload-mapper.js` (si requiere transformación):**
   - Por defecto `normalizePieceOutput` recorta strings y convierte vacíos a
     `null`. Si tu pieza devuelve un formato especial (por ejemplo, booleano,
     número, array o texto compuesto), añade su caso en `normalizePieceOutput`.

### Paso 2. Presentación (`assets/form-builder/presentation/`) — *DOM y estilos*

1. **Crear el renderizador de la pieza** en `presentation/pieces/` (en un módulo
   existente afín o creando uno nuevo si es compleja):
   - Debe recibir `(piece, ctx)` y devolver un elemento DOM con
     `dataset: { pieceName: piece.name }` en su `.form-group` (esto es lo que
     permite al motor ocultar, deshabilitar y limpiar la pieza automáticamente
     cuando se usa `showIf`).
   - Al cambiar el valor del usuario, llama a `ctx.setValue(piece.name, valor)`.
   - Registra el controlador con `ctx.registerField(piece, { element, setDisabled, setRequired })`
     para que las reglas condicionales y el foco en errores funcionen solos.
   - **Importante:** dentro de `setDisabled(disabled)`, cuando limpies el campo
     al ocultarlo, pasa `{ sync: false }` (`ctx.setValue(piece.name, "", { sync: false })`)
     para evitar bucles infinitos de sincronización.

   *Ejemplo mínimo de renderizador:*

   ```js
   import { buildClarification, buildFieldLabel, createEl } from "./structural.js";

   export function renderMiPieza(piece, ctx) {
       const group = createEl("div", { className: "form-group", dataset: { pieceName: piece.name } });
       group.append(buildFieldLabel(piece));

       const input = createEl("input", {
           type: "text",
           id: piece.id || piece.name,
           name: piece.name,
           required: Boolean(piece.required)
       });

       input.addEventListener("input", () => {
           input.setCustomValidity("");
           ctx.setValue(piece.name, input.value);
       });

       group.append(input);
       ctx.registerField(piece, {
           element: input,
           setDisabled(disabled) {
               input.disabled = disabled;
               input.required = !disabled && ctx.isRequired(piece);
               if (disabled) {
                   input.value = "";
                   input.setCustomValidity("");
                   ctx.setValue(piece.name, "", { sync: false });
               }
           },
           setRequired(req) {
               input.required = req;
           }
       });

       const clarification = buildClarification(piece);
       if (clarification) group.append(clarification);
       return group;
   }
   ```

2. **Conectar el tipo en `presentation/form-renderer.js`:**
   - Importa tu función de renderizado y añade el `case PIECE_TYPES.MI_PIEZA:` en
     `renderPieceNode(piece, ctx)`.

3. **Estilos en `presentation/form-builder.css`:**
   - Añade las clases CSS específicas de la nueva pieza (preferiblemente con
     prefijo `.fb-...` para evitar colisiones).

### Paso 3. Tests y documentación

1. **Tests unitarios (`tests/unit/form-builder.test.js`):**
   - Añade casos que prueben `validateFormSchema`, `validateFormValues` y
     `buildSubmissionPayload` con la nueva pieza (incluyendo ocultación por
     `showIf` si aplica) y ejecuta `npm run test:unit`.
2. **Documentación:**
   - Añade la nueva pieza al catálogo de este documento (sección 2) y, si es
     oportuno, un ejemplo en `docs/guia-crear-formulario-modular.md`.

