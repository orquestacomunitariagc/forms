# Documentación y Plan: Portal Centralizado de Formularios y Administración Unificada OCGC

> **Estado**: Implementado  
> **Fecha de actualización**: 2026-11-20  
> **Ámbito**: Orquesta y Coro de Gran Canaria (OCGC)  

---

## 1. Visión y Objetivos del Proyecto

El objetivo de este proyecto es centralizar el acceso y la gestión de todos los formularios de la OCGC bajo un único portal web y un único panel de administración:

1. **Portal Centralizado (Landing Hub en `index.html`)**:
   - Una única URL pública de entrada donde se visualizan todas las convocatorias activas mediante tarjetas atractivas con la identidad visual corporativa de la OCGC.
   - Si no hay formularios abiertos, muestra un estado elegante informando que no hay convocatorias en curso.
   - Soporte para redirección inteligente mediante parámetros directos (ej. `?f=asistencia` o `?form=coro_infantil`).
2. **Control de Acceso ("Gatekeeper" Universal)**:
   - Permite activar o desactivar cada formulario en vivo desde el panel de control (con persistencia compartida en Supabase).
   - Bloquea el acceso y la inserción de respuestas incluso si un usuario accede directamente mediante la URL del formulario (`formulario.html`, `ensayos_tarde.html`, `coro_infantil/index.html`).
3. **Panel de Administración Unificado (`admin.html`)**:
   - Una única pantalla de inicio de sesión y gestión integral para todo el equipo de administración.
   - Cuatro secciones de control:
     1. **⚙️ Control de Formularios**: Interruptores en vivo (Publicado / Oculto), contadores de respuestas, enlace directo copiable y acceso directo a cada formulario.
     2. **🎵 Ficha de Participación**: Gestión completa de orquesta y coro adulto (resumen, tabla, por miembro, por secciones, filtros, exportación CSV, Excel con formato y PDF).
     3. **🎻 Ensayos de Tarde**: Consulta y exportación de disponibilidad de la orquesta para ensayos dobles.
     4. **👶 Coro Infantil**: Búsqueda global, filtros por franja horaria, disponibilidad y experiencia previa, visualización de datos de ambos progenitores, modal de detalle completo y exportaciones a Excel y CSV.

---

## 2. Arquitectura del Sistema

```mermaid
flowchart TD
    User([Usuario / Músico / Familia]) --> LandingHub["index.html (Portal Central OCGC)"]
    
    subgraph Storage [Supabase Cloud]
        DBSettings[(form_settings)]
        DBAsistencia[(respuestas_asistencia)]
        DBAfternoon[(respuestas_ensayos_tarde)]
        DBKids[(inscripciones_coro_infantil)]
    end

    LandingHub -->|1. Consulta formularios activos| DBSettings
    
    LandingHub -->|Acceso| Form1["formulario.html (Ficha Participación)"]
    LandingHub -->|Acceso| Form2["ensayos_tarde.html (Ensayos de Tarde)"]
    LandingHub -->|Acceso| Form3["coro_infantil/index.html (Coro Infantil)"]

    Form1 & Form2 & Form3 -.->|Gatekeeper en carga y submit| Gate["assets/form-gate.js"]
    Gate -.->|Valida estado| DBSettings

    Form1 -->|Insert| DBAsistencia
    Form2 -->|Insert| DBAfternoon
    Form3 -->|Insert| DBKids

    Admin([Equipo de Administración]) --> AdminPanel["admin.html (Panel Central Unificado)"]
    AdminPanel <-->|Supabase Auth| Storage
    AdminPanel <-->|Toggle en vivo & Lectura| DBSettings
    AdminPanel <-->|Lectura & Exportaciones| DBAsistencia & DBAfternoon & DBKids
```

---

## 3. Registro Centralizado de Formularios (`assets/forms-registry.js`)

Todos los formularios del portal están definidos en un registro único con metadatos unificados:

| Slug | Título | Categoría | Archivo HTML | Tabla Supabase |
|---|---|---|---|---|
| `asistencia` | Ficha de participación | Orquesta y Coro | `formulario.html` | `respuestas_asistencia` |
| `ensayos_tarde` | Ensayos de tarde | Orquesta | `ensayos_tarde.html` | `respuestas_ensayos_tarde` |
| `coro_infantil` | Coro Infantil OCGC | Infantil y Juvenil | `coro_infantil/index.html` | `inscripciones_coro_infantil` |

### Funciones Principales:
- `fetchAllFormSettings(client)`: Obtiene el mapa completo de estados desde la tabla `form_settings`.
- `isFormPublished(slug, client)`: Comprueba si un formulario específico está abierto o cerrado.
- `setFormPublished(slug, published, client)`: Actualiza mediante `upsert` el estado de publicación en Supabase (requiere autenticación).

---

## 4. Script SQL para Supabase (`supabase/schema_form_settings.sql`)

Para habilitar la persistencia del estado en vivo en Supabase, se debe ejecutar la siguiente sentencia en el **SQL Editor** del proyecto de Supabase:

```sql
create table if not exists public.form_settings (
    slug text primary key,
    title text not null,
    description text,
    published boolean not null default true,
    closed_message text default 'Este formulario se encuentra cerrado actualmente.',
    updated_at timestamptz not null default now()
);

-- Semilla inicial
insert into public.form_settings (slug, title, description, published, closed_message)
values
    ('asistencia', 'Ficha de participación', 'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC.', true, 'El plazo para completar la ficha de participación de este programa ha finalizado.'),
    ('ensayos_tarde', 'Ensayos de tarde', 'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.', true, 'La encuesta sobre los ensayos de tarde ya ha concluido.'),
    ('coro_infantil', 'Inscripción Coro Infantil OCGC', 'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.', true, 'El periodo de inscripción para las pruebas del Coro Infantil está cerrado.')
on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description;

-- Row Level Security (RLS)
alter table public.form_settings enable row level security;

-- Lectura pública para la portada y gatekeeper
create policy "form_settings_select_public" on public.form_settings
    for select to anon, authenticated using (true);

-- Modificación exclusiva para administradores autenticados
create policy "form_settings_insert_auth" on public.form_settings
    for insert to authenticated with check (true);

create policy "form_settings_update_auth" on public.form_settings
    for update to authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select on public.form_settings to anon, authenticated;
grant insert, update on public.form_settings to authenticated;
```

---

## 5. Control de Acceso y Gatekeeper (`assets/form-gate.js`)

Cada formulario carga al inicio el módulo `initFormGate(slug)`. Si el formulario está despublicado:
1. Oculta el formulario (`<form>`) y deshabilita todos sus campos.
2. Renderiza una tarjeta elegante con icono 🔒, título *"Convocatoria / Formulario Cerrado"*, el mensaje personalizado configurado en la base de datos y un botón *"← Volver a la portada de convocatorias"*.
3. En el momento de enviar (`submit`), se ejecuta `verifyBeforeSubmit(slug)` para evitar envíos de última hora si la convocatoria se cerró mientras el usuario tenía la página abierta.

---

## 6. Panel de Administración Unificado (`admin.html` + `admin.js`)

El panel unificado integra:
- **Pestaña 1: Control de Formularios**:
  - Interruptores interactivos tipo *Switch* para publicar/ocultar cada formulario inmediatamente.
  - Contador de respuestas recibidas en cada formulario.
  - Botón para copiar el enlace directo al portapapeles y enlace para abrir el formulario en una pestaña nueva.
- **Pestaña 2: Ficha de Participación**:
  - Sub-vistas (Tabla general, Por miembro, Por secciones).
  - Filtros dinámicos de agrupación, instrumento, conciertos y ensayos.
  - Exportación a CSV, Excel (con estilos, formato condicional y fórmulas) y PDF (formato apaisado para orquesta/coro).
- **Pestaña 3: Ensayos de Tarde**:
  - Matriz de disponibilidad con indicadores de asistencia, totales y porcentajes.
  - Exportaciones a CSV, Excel y PDF.
- **Pestaña 4: Coro Infantil**:
  - Buscador reactivo por nombre de menor, progenitores, email o teléfono.
  - Filtros por franja horaria de audición, disponibilidad y experiencia coral previa.
  - Visualización completa de ambos progenitores, datos médicos y autorizaciones legales.
  - Modal emergente con ficha detallada individual.
  - Exportación directa a Excel y CSV.

---

## 7. Cómo añadir un nuevo formulario en el futuro

Para incorporar un nuevo formulario (por ejemplo: `audiciones_adultos.html`):

1. **Crear el archivo del formulario**:
   - Crear el archivo HTML (ej. `audiciones_adultos.html`) y añadir en su pie:
     ```html
     <script type="module">
         import { initFormGate } from './assets/form-gate.js';
         initFormGate('audiciones_adultos');
     </script>
     ```
2. **Registrarlo en `assets/forms-registry.js`**:
   - Añadir una entrada al array `FORMS_REGISTRY`:
     ```javascript
     {
         slug: 'audiciones_adultos',
         title: 'Audiciones Coro de Adultos',
         category: 'Coro',
         description: 'Inscripción para audiciones de voces graves y agudas.',
         href: 'audiciones_adultos.html',
         table: 'inscripciones_audiciones_adultos',
         icon: '🎤',
         defaultPublished: true
     }
     ```
3. **Insertar fila en Supabase**:
   - Se puede insertar manualmente o simplemente abrir `admin.html` y activar el interruptor correspondiente, el cual creará automáticamente la fila mediante `upsert`.
