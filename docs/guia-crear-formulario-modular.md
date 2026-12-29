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

## 5. Correo automático con las respuestas del formulario

El motor modular no envía correos por sí mismo. El envío se realiza en el
servidor mediante esta cadena:

1. El formulario inserta la respuesta en su tabla SQL.
2. Un Database Webhook `INSERT` envía el registro completo a la Edge Function
   `supabase/functions/send-confirmation-email/index.ts`.
3. La Edge Function comprueba `x-webhook-secret`, identifica la tabla en
   `payload.table`, construye el correo con las respuestas y lo envía por SMTP a
   la dirección o direcciones indicadas en el propio registro.

> **Importante:** el sistema es por tabla, no automático para cualquier tabla
> nueva. Cada formulario que deba enviar correo necesita:
> 1. una función constructora del correo en la Edge Function;
> 2. una rama `payload.table === "..."` que la invoque;
> 3. un webhook/trigger `INSERT` sobre su tabla.
>
> Añadir solo la columna del correo no envía nada.

### 5.1. Preparar los correos en el formulario y la tabla

- Guarda siempre el correo en una columna (`email`, `guardian_email`, etc.) y
  declara la pieza `email` con `required: true` si debe ser obligatorio.
- Si el formulario recoge **varios correos**, todos los que deban recibir copia
  tienen que incluirse como destinatarios en la Edge Function:
  - primera dirección válida → `to`;
  - direcciones adicionales válidas y distintas → `cc` (o una lista separada
    por comas en `to`);
  - ignora valores vacíos, inválidos o duplicados (comparando sin mayúsculas).
- La Edge Function debe incluir en el cuerpo del correo **las respuestas
  introducidas** (normalmente con `buildEmailLayout` y `buildRowsHtml`), no solo
  un acuse genérico.

### 5.2. Añadir la plantilla a la Edge Function

En `supabase/functions/send-confirmation-email/index.ts`:

1. Crea una función `build<NombreFormulario>Email(record)` que reciba el
   `record` del webhook y devuelva:
   ```js
   {
       to,       // dirección principal válida
       cc,       // dirección(es) adicional(es) o undefined
       subject,
       html,
       text
   }
   ```
   Si no hay ningún destinatario válido, debe devolver `null`.
2. Usa `buildEmailLayout(...)` para mantener el diseño corporativo y
   `escapeHtml(...)` para evitar inyección de HTML. Incluye en `rows` todas las
   respuestas relevantes del formulario.
3. Añade la rama correspondiente en `Deno.serve`:
   ```ts
   } else if (payload.table === "respuestas_mi_formulario") {
       emailData = buildMiFormularioEmail(record);
   }
   ```
   Sin esta rama la función responde `{ skipped: true, reason: "Unsupported table: ..." }`.

### 5.3. Configurar el webhook o trigger en cada entorno

- **Supabase Cloud (producción):**
  1. Despliega la Edge Function actualizada:
     ```powershell
     npx --yes supabase secrets set --env-file supabase/.env
     npx --yes supabase functions deploy send-confirmation-email --no-verify-jwt
     ```
  2. En **Supabase Dashboard → Integrations → Webhooks**, crea un webhook
     `INSERT` sobre `public.respuestas_mi_formulario`:
     - método `POST`;
     - URL `https://<ref-prod>.supabase.co/functions/v1/send-confirmation-email`;
     - cabecera `x-webhook-secret` con el mismo valor de `WEBHOOK_SECRET` que
       espera la Edge Function desplegada. Si rotas el secreto, actualiza
       también todos los webhooks existentes o devolverán `401 Unauthorized`.
       Evita duplicar `WEBHOOK_SECRET` en `supabase/.env` antes de ejecutar
       `secrets set --env-file`: se usa la última línea.
- **Desarrollo local (Supabase Docker):**
  1. Añade el trigger en `supabase/dev/0002_dev_email_webhook.sql`:
     ```sql
     drop trigger if exists trg_dev_email_mi_formulario on public.respuestas_mi_formulario;
     create trigger trg_dev_email_mi_formulario
         after insert on public.respuestas_mi_formulario
         for each row
         execute function public.dev_notify_confirmation_email();
     ```
  2. Aplica los cambios con `npm run db:apply:local`.
  3. El trigger local llama a `http://kong:8000/functions/v1/send-confirmation-email`
     con el secreto `local-dev-webhook-secret`. Debe coincidir con
     `WEBHOOK_SECRET` de `supabase/.env` (usa `supabase/.env.example` como
     plantilla).
- **Servidor propio (`local`):**
  1. Copia la Edge Function actualizada al servidor.
  2. Añade el trigger equivalente en
     `supabase/local_server/0001_local_server_email_webhook.sql` usando
     `public.minors_notify_confirmation_email()`.
  3. Ejecuta el SQL en Supabase Studio del servidor sustituyendo
     `REEMPLAZAR_CON_WEBHOOK_SECRET` por tu `WEBHOOK_SECRET`.

### 5.4. Probar el envío en local

1. Copia `supabase/.env.example` a `supabase/.env` si aún no existe.
2. Arranca Supabase local y aplica migraciones:
   ```powershell
   npm run db:local:start
   npm run db:apply:local
   ```
3. Sirve las Edge Functions en otra terminal:
   ```powershell
   npm run functions:serve
   ```
4. Envía el formulario y abre Mailpit en `http://127.0.0.1:54324` para comprobar
   que el correo llega a todos los destinatarios con las respuestas correctas.
5. Si no llega, revisa la respuesta de la función:
   - `Unsupported table`: falta la rama `payload.table` en la Edge Function.
   - `No valid recipient email`: no se encontró ningún correo válido en el registro.
   - `401`: `x-webhook-secret` y `WEBHOOK_SECRET` no coinciden.

### 5.5. Habilitar el envío programado de las respuestas

El panel de administración permite programar exportaciones (PDF, Excel y CSV) de
los formularios del registro. Para que una tabla nueva funcione:

1. **Restricción de tabla:** `public.scheduled_exports` solo admite tablas con
   prefijo `respuestas_` o `inscripciones_`, además de las excepciones indicadas
   en `scheduled_exports_table_name_check`. Si la tabla nueva no sigue esos
   prefijos (por ejemplo `pruebas_coro`), crea una migración que elimine y vuelva
   a crear la restricción incluyendo su nombre:
   ```sql
   alter table public.scheduled_exports
       drop constraint if exists scheduled_exports_table_name_check;
   alter table public.scheduled_exports
       add constraint scheduled_exports_table_name_check check (
           table_name = any (array['v_miembros_completo', 'miembros', 'pruebas_coro']::text[])
           or table_name ~ '^(respuestas|inscripciones)_[a-z0-9_]+$'
       );
   ```
2. **Columnas del archivo:** añade una entrada para la tabla en `TABLE_SPECS`
   de `supabase/functions/send-scheduled-exports/index.ts` con las cabeceras y el
   mapeo de columnas deseados. Si no existe, la función usa una exportación
   genérica con todas las columnas.
3. **Desplegar la función:**
   ```powershell
   npx --yes supabase functions deploy send-scheduled-exports --no-verify-jwt
   ```
4. **Cron de envíos:** el cron `ocgc_send_scheduled_exports` llama a la función
   con la cabecera `x-webhook-secret`. Debe usar el mismo `WEBHOOK_SECRET` que la
   Edge Function; si rotas el secreto, actualiza también el comando del cron.

---

## 6. Publicar en producción

1. Revisa y aplica la migración en el proyecto Supabase de producción:
   ```powershell
   npm run db:apply:prod:check
   npm run db:apply:prod
   ```
2. Si el formulario debe enviar correo automático con las respuestas, completa y
   despliega lo indicado en la **sección 5** antes de publicar.
3. Sube los cambios a `main` para que GitHub Actions construya `_site` y publique en GitHub Pages:
   ```powershell
   git add .
   git commit -m "feat: nuevo formulario mi_formulario"
   git push origin main
   ```
4. Entra en el panel de administración de producción (`https://<usuario>.github.io/<repo>/<ADMIN_PATH>.html`), configura el modo de acceso (`public`, `group` o `token`) y publica el formulario cuando esté listo.
