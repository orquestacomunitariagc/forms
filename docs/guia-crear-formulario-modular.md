# Guía para crear, probar y publicar un formulario modular · OCGC

Guía práctica paso a paso para crear un formulario nuevo desde cero usando
todas las piezas del motor modular (`assets/form-builder/`), probarlo en
entorno local y desplegarlo en producción.

> Para el detalle técnico de la arquitectura, el catálogo de piezas y **cómo
> crear nuevos componentes paso a paso**, consulta
> [arquitectura-formularios-por-piezas.md](./arquitectura-formularios-por-piezas.md#4-cómo-añadir-una-pieza-nueva-al-motor).

---

## 1. Crear la tabla en Supabase (`supabase/migrations/`)

Crea una nueva migración numerada (por ejemplo `supabase/migrations/0008_mi_formulario.sql`):

```sql
create table if not exists public.respuestas_mi_formulario (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    email text not null,
    phone text not null,
    birth_date date not null,
    age int,
    comments text,
    voice_type text not null,
    previous_experience boolean not null,
    sections text,
    group_name text,
    rehearsal_dates text,
    absence_dates text,
    pdf_read boolean not null default false,
    data_protection_accepted boolean not null default true
);

alter table public.respuestas_mi_formulario enable row level security;

drop policy if exists respuestas_mi_formulario_insert on public.respuestas_mi_formulario;
create policy respuestas_mi_formulario_insert
    on public.respuestas_mi_formulario
    for insert to anon, authenticated
    with check (true);

drop policy if exists respuestas_mi_formulario_admin_select on public.respuestas_mi_formulario;
create policy respuestas_mi_formulario_admin_select
    on public.respuestas_mi_formulario
    for select to authenticated
    using (public.es_admin());

grant usage on schema public to anon, authenticated;
grant insert on public.respuestas_mi_formulario to anon, authenticated;
grant select on public.respuestas_mi_formulario to authenticated;

insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values (
    'mi_formulario',
    'Mi Formulario Completo',
    'Formulario de ejemplo con todas las piezas del motor modular.',
    false,
    'public',
    'El plazo de este formulario está cerrado.'
)
on conflict (slug) do nothing;
```

---

## 2. Registrar el formulario en el portal y en el build

1. En `assets/forms-registry.js`, añade una entrada dentro de `FORMS_REGISTRY`:

```js
{
    slug: 'mi_formulario',
    title: 'Mi Formulario Completo',
    category: 'General',
    description: 'Formulario modular con todas las piezas.',
    href: 'mi_formulario/index.html',
    table: 'respuestas_mi_formulario',
    icon: '🎼',
    defaultPublished: false,
    defaultAccessType: 'public'
}
```

2. En `scripts/build-site.mjs`, añade `'mi_formulario'` al array `PUBLIC_ENTRIES`
   para que la carpeta se incluya en `_site/` al publicar en GitHub Pages.

> **Panel de administración automático:** al registrar el formulario en
> `FORMS_REGISTRY` con su `table`, `admin.html` genera **automáticamente** su
> pestaña propia con tabla de respuestas, buscador, modal de detalle y
> exportación a **CSV**, **Excel** y **PDF**, sin necesidad de tocar `admin.html`
> ni `admin.js`.

---

## 3. Crear la carpeta del formulario (`mi_formulario/`)

Crea los cuatro archivos siguientes dentro de `mi_formulario/`:

### 3.1. `mi_formulario/index.html`

```html
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title>Mi Formulario Completo – OCGC</title>
    <link href="https://fonts.googleapis.com/css2?family=Montserrat+Alternates:wght@300;400;500;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../style.css?v=7">
    <link rel="stylesheet" href="../assets/form-builder/presentation/form-builder.css">
    <!-- Opcional: solo si usas absence_calendar con calendario visual -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css">
    <link rel="icon" type="image/png" href="../assets/logo_OCGC_simple.png">
</head>
<body>
    <div id="app">
        <div class="container">
            <p style="text-align:center;color:#64748b;margin:0;">Cargando formulario…</p>
        </div>
    </div>

    <!-- Opcional: solo si usas absence_calendar con calendario visual -->
    <script defer src="https://cdn.jsdelivr.net/npm/flatpickr"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/flatpickr/dist/l10n/es.js"></script>

    <script type="module" src="script.js"></script>
</body>
</html>
```

### 3.2. `mi_formulario/schema.js` (todas las piezas disponibles)

```js
import { PIECE_TYPES } from "../assets/form-builder/index.js";

export const MI_FORMULARIO_SCHEMA = {
    slug: "mi_formulario",
    table: "respuestas_mi_formulario",
    thankYouUrl: "thank-you.html",
    pieces: [
        // 1. Cabecera
        {
            type: PIECE_TYPES.HEADER,
            title: "Convocatoria de Prueba – OCGC",
            description: "Ejemplo que incluye todas las piezas disponibles en el motor.",
            infoList: [
                { label: "Lugar", value: "IES La Isleta, C/ Juan Rejón 85" },
                { label: "Horario", value: "Sábados por la mañana" }
            ]
        },

        // 2. Caja informativa, horario y documento PDF
        {
            type: PIECE_TYPES.SECTION,
            title: "1. Información previa y documento",
            children: [
                {
                    type: PIECE_TYPES.INFO_BOX,
                    title: "Aviso importante",
                    items: ["Lee la planificación antes de continuar."]
                },
                {
                    type: PIECE_TYPES.SCHEDULE_BOX,
                    variant: "schedule",
                    title: "Horario previsto de ensayos:",
                    items: [
                        { day: "Martes", time: "de 18:00 a 22:00" },
                        { day: "Sábados", time: "de 10:00 a 14:00" }
                    ]
                },
                {
                    type: PIECE_TYPES.PDF_ACKNOWLEDGEMENT,
                    name: "pdfRead",
                    column: "pdf_read",
                    label: "Lectura de planificación",
                    promptText: "Consulta aquí la",
                    buttonLabel: "Planificación del programa (PDF)",
                    pdfUrl: "../assets/planificacion_orquesta.pdf",
                    checkboxLabel: "He leído detenidamente la planificación",
                    requireOpenFirst: true,
                    required: true
                }
            ]
        },

        // 3. Datos personales (se muestra al marcar pdfRead)
        {
            type: PIECE_TYPES.SECTION,
            title: "2. Datos personales",
            showIf: { field: "pdfRead", truthy: true },
            children: [
                {
                    type: PIECE_TYPES.SHORT_TEXT,
                    name: "fullName",
                    column: "full_name",
                    label: "Nombre y apellidos",
                    placeholder: "Nombre y apellidos",
                    autocomplete: "name",
                    required: true
                },
                {
                    type: PIECE_TYPES.EMAIL,
                    name: "email",
                    column: "email",
                    label: "Correo electrónico",
                    placeholder: "nombre@correo.com",
                    required: true
                },
                {
                    type: PIECE_TYPES.TEL,
                    name: "phone",
                    column: "phone",
                    label: "Teléfono de contacto",
                    placeholder: "Ej. 600 000 000",
                    clarification: "Preferiblemente con WhatsApp.",
                    minDigits: 9,
                    required: true
                },
                {
                    type: PIECE_TYPES.DATE,
                    name: "birthDate",
                    column: "birth_date",
                    label: "Fecha de nacimiento",
                    maxToday: true,
                    linkedAgeField: "age",
                    referenceDate: new Date(2026, 11, 10),
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "select",
                    name: "age",
                    column: "age",
                    valueType: "number",
                    label: "Edad",
                    placeholder: "Selecciona la edad",
                    options: Array.from({ length: 85 }, (_, i) => String(i + 6)),
                    required: false
                }
            ]
        },

        // 4. Selecciones y piezas de dominio OCGC
        {
            type: PIECE_TYPES.SECTION,
            title: "3. Disponibilidad y perfil musical",
            showIf: { field: "pdfRead", truthy: true },
            children: [
                {
                    type: PIECE_TYPES.GROUP_SELECTOR,
                    name: "groupName",
                    column: "group_name",
                    label: "Agrupación",
                    options: [
                        { value: "orquesta", label: "Orquesta" },
                        { value: "coro", label: "Coro" }
                    ],
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-inline",
                    name: "voiceType",
                    column: "voice_type",
                    label: "Registro / cuerda",
                    options: ["Tenor", "Bajo", "Violín", "No lo sé"],
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "previousExperience",
                    column: "previous_experience",
                    label: "¿Tienes experiencia previa?",
                    yesLabel: "Sí",
                    noLabel: "No",
                    required: true
                },
                {
                    type: PIECE_TYPES.MULTIPLE_CHOICE,
                    name: "sections",
                    column: "sections",
                    label: "Instrumentos o secciones de interés",
                    options: ["Cuerda", "Viento", "Percusión", "Coro", "Ninguna"],
                    exclusiveOption: "Ninguna",
                    minSelected: 1,
                    required: true
                },
                {
                    type: PIECE_TYPES.REHEARSAL_DATES_CHOICE,
                    layout: "radio-stacked",
                    name: "rehearsalDates",
                    column: "rehearsal_dates",
                    label: "Disponibilidad para ensayos extraordinarios",
                    dates: [
                        { date: "12/12/2026", label: "Sábado 12 de diciembre" },
                        { date: "09/01/2027", label: "Sábado 9 de enero" }
                    ],
                    allowAllOption: true,
                    allowNoneOption: true,
                    required: true
                },
                {
                    type: PIECE_TYPES.ABSENCE_CALENDAR,
                    name: "absenceDates",
                    column: "absence_dates",
                    label: "Días en los que NO podrías asistir",
                    allowedDates: ["12/12/2026", "19/12/2026", "09/01/2027"],
                    showIf: { field: "previousExperience", equals: "no" },
                    requiredIf: { field: "previousExperience", equals: "no" }
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "comments",
                    column: "comments",
                    label: "Observaciones (opcional)",
                    rows: 3,
                    maxLength: 500,
                    placeholder: "Cualquier detalle adicional"
                }
            ]
        },

        // 5. Consentimiento y pie de envío
        {
            type: PIECE_TYPES.SECTION,
            title: "4. Protección de datos",
            children: [
                {
                    type: PIECE_TYPES.CONSENT_CHECKBOX,
                    name: "dataProtection",
                    column: "data_protection_accepted",
                    label: "Consentimiento",
                    text: "Acepto el tratamiento de mis datos conforme al RGPD.",
                    required: true
                }
            ]
        },
        {
            type: PIECE_TYPES.SUBMIT_FOOTER,
            submitLabel: "Enviar solicitud",
            submittingLabel: "Enviando…"
        }
    ]
};

export const MI_FORMULARIO_THANK_YOU = {
    title: "¡Respuesta recibida!",
    message: "Muchas gracias por completar el formulario. Hemos registrado correctamente tus datos.",
    nextStep: {
        label: "Próximo paso",
        text: "Nos pondremos en contacto contigo por teléfono o correo electrónico."
    },
    footnote: "Ya puedes cerrar esta pestaña."
};
```

### 3.3. `mi_formulario/script.js`

```js
import {
    mountModularForm,
    createSupabaseFormRepository,
    createFormGateAdapter
} from "../assets/form-builder/index.js";
import { MI_FORMULARIO_SCHEMA } from "./schema.js";

function mount() {
    mountModularForm({
        root: document.getElementById("app"),
        schema: MI_FORMULARIO_SCHEMA,
        repositoryPort: createSupabaseFormRepository({ slug: MI_FORMULARIO_SCHEMA.slug }),
        gatePort: createFormGateAdapter()
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
} else {
    mount();
}
```

### 3.4. `mi_formulario/thank-you.html`

Usa el renderizador modular `mountThankYouPage` apuntando a `MI_FORMULARIO_THANK_YOU`
definido en `schema.js`:

```html
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title>¡Respuesta recibida! – OCGC</title>
    <link href="https://fonts.googleapis.com/css2?family=Montserrat+Alternates:wght@300;400;500;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../style.css?v=7">
    <link rel="stylesheet" href="../assets/form-builder/presentation/form-builder.css">
    <link rel="icon" type="image/png" href="../assets/logo_OCGC_simple.png">
</head>
<body>
    <div id="app"></div>

    <script type="module">
        import { mountThankYouPage } from "../assets/form-builder/index.js";
        import { MI_FORMULARIO_THANK_YOU } from "./schema.js";

        mountThankYouPage({
            root: document.getElementById("app"),
            schema: MI_FORMULARIO_THANK_YOU
        });
    </script>
</body>
</html>
```

---

## 4. Probar en local (Supabase Docker)

1. Arranca Docker Desktop y Supabase local (si no está iniciado):
   ```powershell
   npm run db:local:start
   ```
2. Aplica la nueva migración en la base de datos local:
   ```powershell
   npm run db:apply:local
   ```
3. Ejecuta las pruebas unitarias para validar que la configuración y el esquema no rompen nada:
   ```powershell
   npm run test:unit
   ```
4. Arranca el servidor local:
   ```powershell
   npm run dev
   ```
5. Activa el formulario desde el panel local (`http://localhost:4173/admin.html` → **Control de Formularios** → `Mi Formulario Completo`).
6. Abre `http://localhost:4173/mi_formulario/index.html`, prueba todas las piezas (incluida la visibilidad condicional, validaciones, calendario y envío) y comprueba en Supabase Studio (`http://127.0.0.1:54323`) que la fila se guarda en `respuestas_mi_formulario` y que al pulsar **Atrás** desde `thank-you.html` no vuelve al formulario.

---

## 5. Publicar en producción

1. Revisa y aplica la migración en el proyecto Supabase de producción:
   ```powershell
   npm run db:apply:prod:check
   npm run db:apply:prod
   ```
2. *(Opcional)* Si el formulario requiere correo automático de confirmación, añade su plantilla en `supabase/functions/send-confirmation-email/index.ts`, despliega la Edge Function y crea el Database Webhook correspondiente para `public.respuestas_mi_formulario` (`INSERT`).
3. Sube los cambios a `main` para que GitHub Actions construya `_site` y publique en GitHub Pages:
   ```powershell
   git add .
   git commit -m "feat: nuevo formulario mi_formulario"
   git push origin main
   ```
4. Entra en el panel de administración de producción (`https://<usuario>.github.io/<repo>/<ADMIN_PATH>.html`), configura el modo de acceso (`public`, `group` o `token`) y publica el formulario cuando esté listo.
