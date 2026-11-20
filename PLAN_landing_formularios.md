# Documentación de Arquitectura: Portal Centralizado y Formularios Modulares OCGC

> **Estado**: Implementado y en producción  
> **Fecha de actualización**: 2026-11-20  
> **Ámbito**: Orquesta y Coro de Gran Canaria (OCGC)  

---

## 1. Visión y Objetivos

El sistema proporciona una solución centralizada, modular y escalable para todas las convocatorias, encuestas y fichas de la OCGC:

1. **Portal Centralizado (`index.html`)**:
   - Una única URL pública de entrada donde se visualizan todas las convocatorias activas mediante tarjetas dinámicas corporativas.
   - Si no hay convocatorias activas, muestra una pantalla informativa elegante.
   - Soporta redirecciones directas mediante query parameters (ej. `?f=asistencia` o `?form=coro_infantil`).
2. **Arquitectura Modular por Carpetas (Feature Folders)**:
   - Cada formulario se aloja en su **propia carpeta independiente** con su propio `index.html`, `script.js` y `thank-you.html`.
   - Se evitan mezclas de archivos en la raíz del repositorio.
   - Creación de nuevos formularios en minutos mediante la carpeta plantilla `_plantilla_formulario/`.
3. **Recursos Compartidos Centralizados (`assets/`)**:
   - Una única fuente de verdad para los logos de la OCGC, la configuración de Supabase, el registro de formularios y el gatekeeper universal.
4. **Control de Acceso ("Gatekeeper" Universal)**:
   - Permite activar o desactivar cada formulario en vivo desde el panel de control de administración.
   - Bloquea el acceso y la inserción de respuestas incluso si un usuario entra por la URL directa de la subcarpeta.
5. **Panel de Administración Unificado (`admin.html`)**:
   - Un único inicio de sesión para todo el equipo de gestión.
   - Gestión integral de respuestas para todos los formularios existentes.
   - Indicador visual del entorno conectado (`🛠️ BD: Desarrollo` vs `🌐 Producción`).

---

## 2. Mapa del Repositorio

```text
participación/
│
├── index.html                   <-- Portal Central / Landing Hub
├── admin.html                   <-- Panel de Administración Central Unificado
├── admin.js                     <-- Lógica del panel central
├── style.css                    <-- Estilos globales y paleta de la OCGC
│
├── assets/                      <-- RECURSOS COMPARTIDOS (Única fuente de verdad)
│   ├── logo_OCGC.png            <-- Logos corporativos
│   ├── logo_OCGC_simple.png
│   ├── supabase-config.js       <-- Configuración única Supabase (Prod / Dev con conmutación automática)
│   ├── forms-registry.js        <-- Registro central de formularios
│   ├── form-gate.js             <-- Gatekeeper universal (bloqueo automático si está cerrado)
│   ├── config.js                <-- Configuración del programa orquestal activo
│   ├── apply-config.js          <-- Aplicador de títulos y nombres del programa
│   ├── fechas_ensayos_*.txt     <-- Fechas de ensayos del programa musical
│   └── planificacion_*.pdf      <-- PDF de planificación descargable
│
├── supabase/                    <-- Scripts SQL y migraciones
│   ├── setup_dev_database.sql   <-- Script completo de inicialización (todas las tablas)
│   └── schema_form_settings.sql <-- Tabla form_settings y políticas RLS
│
├── asistencia/                  <-- [Módulo] Ficha de participación (Orquesta y Coro)
│   ├── index.html
│   ├── script.js
│   └── thank-you.html
│
├── ensayos_tarde/               <-- [Módulo] Ensayos de tarde (Orquesta)
│   ├── index.html
│   ├── script.js
│   └── thank-you.html
│
├── coro_infantil/               <-- [Módulo] Inscripciones Coro Infantil
│   ├── index.html
│   ├── script.js
│   ├── style.css
│   └── thank-you.html
│
├── registro/                    <-- [Módulo] Alta censal de nuevos miembros (acceso nominal)
│   ├── index.html
│   ├── script.js
│   └── thank-you.html
│
├── _plantilla_formulario/       <-- [Plantilla] Carpeta base para crear nuevos formularios
│   ├── README.md                <-- Guía de uso en 3 pasos
│   ├── index.html               <-- Estructura visual con diseño OCGC
│   ├── script.js                <-- Lógica de validación, gatekeeper y envío
│   ├── thank-you.html           <-- Confirmación de respuesta
│   └── schema.sql               <-- Plantilla de tabla SQL para Supabase
```

---

## 3. Registro Centralizado de Formularios (`assets/forms-registry.js`)

Todos los formularios activos se registran en una única lista:

```javascript
export const FORMS_REGISTRY = [
    {
        slug: 'asistencia',
        title: 'Ficha de participación',
        category: 'Orquesta y Coro',
        description: 'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC.',
        href: 'asistencia/index.html',
        table: 'respuestas_asistencia',
        icon: '🎵',
        defaultPublished: true
    },
    {
        slug: 'ensayos_tarde',
        title: 'Ensayos de tarde',
        category: 'Orquesta',
        description: 'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        href: 'ensayos_tarde/index.html',
        table: 'respuestas_ensayos_tarde',
        icon: '🎻',
        defaultPublished: true
    },
    {
        slug: 'coro_infantil',
        title: 'Coro Infantil OCGC',
        category: 'Infantil y Juvenil',
        description: 'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        href: 'coro_infantil/index.html',
        table: 'inscripciones_coro_infantil',
        icon: '👶',
        defaultPublished: true,
        defaultAccessType: 'public'
    },
    {
        slug: 'registro',
        title: 'Registro de Miembro',
        category: 'Censo OCGC',
        description: 'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro (acceso nominal).',
        href: 'registro/index.html',
        table: 'miembros_ocgc',
        icon: '📝',
        defaultPublished: true,
        defaultAccessType: 'token',
        showInPortal: false
    }
];
```

---

## 4. Estrategia de Control de Acceso y Tokens

El sistema soporta tres modalidades de acceso por formulario:

1. **Público (`access_type: 'public'`)**:
   - Abierto a cualquier persona mientras el formulario esté publicado.
   - Aparece listado en la portada central `index.html`.
2. **Token de Grupo / WhatsApp (`access_type: 'group'`)**:
   - Enlace único multi-uso con token (`?t=TOKEN`) pensado para su difusión en grupos cerrados de WhatsApp.
   - Válido para todos los miembros sin necesidad de autocompletar datos personales por adelantado.
   - Se mantiene activo contabilizando los usos hasta que el administrador lo desactiva o regenera desde el panel de control.
3. **Token Nominal de Un Solo Uso (`access_type: 'token'`)**:
   - Enlace individualizado con token único (`?t=TOKEN`).
   - Autocompleta automáticamente el nombre del destinatario en el formulario con un candado visual (readonly) para evitar suplantaciones.
   - El token se **quema** (`is_used = true`) inmediatamente tras el primer envío satisfactorio.
   - Si se intenta reutilizar o acceder sin token, el gatekeeper bloquea la interfaz.
   - Formulario prototípico: `registro/` (alta en el Censo de Miembros OCGC).

### Tablas de Soporte en Supabase:
- **`form_settings`**: Columnas `slug`, `title`, `description`, `published`, `closed_message`, `access_type`.
- **`form_tokens`**: Columnas `id`, `form_slug`, `token`, `token_type` ('group' | 'nominal'), `recipient_name`, `description`, `is_active`, `is_used`, `usage_count`, `last_used_at`, `created_at`.
- **`miembros_ocgc`**: Columnas `id`, `full_name`, `dni`, `phone`, `email`, `agrupacion`, `instrument`, `locality`, `token_used`, `created_at`.
- Script de migración: `supabase/schema_tokens_and_members.sql`.

---

## 5. Cómo Crear un Nuevo Formulario en 3 Pasos

Gracias a la carpeta plantilla `_plantilla_formulario/`, crear una nueva convocatoria es un proceso estandarizado:

1. **Duplicar carpeta**:
   - Copia `_plantilla_formulario/` y renómbrala (por ejemplo: `audiciones_adultos/`).
2. **Personalizar campos**:
   - En `index.html`: Cambia el título y las preguntas.
   - En `script.js`: Configura `FORM_SLUG` y `TABLE_NAME`, y ajusta el `payload`.
   - En `schema.sql`: Ejecuta la creación de la tabla en Supabase (Dev y Prod).
3. **Registrarlo en `assets/forms-registry.js`**:
   - Añade la entrada correspondiente con su `slug`, `title`, `href: 'audiciones_adultos/'` y `table`.

*Automáticamente:*
- La tarjeta aparecerá en el portal `index.html`.
- Tendrá control de activación en vivo en `admin.html`.
- Contará con bloqueo automático si está cerrado.

---

## 5. Conexión de Base de Datos y Entornos (Dev / Prod)

El archivo `assets/supabase-config.js` detecta automáticamente si se navega en local o en producción:

- **En local** (`localhost`, `127.0.0.1` o `file:`): Se conecta a `DEV_CONFIG` (tu proyecto de desarrollo en Supabase).
- **En producción** (GitHub Pages): Se conecta a `PROD_CONFIG` (datos reales de la orquesta).
- **Indicador en `admin.html`**: La cabecera muestra en tiempo real una insignia visual (`🛠️ BD: Desarrollo` o `🌐 Producción`) para garantizar que el equipo de gestión sepa exactamente con qué base de datos está interactuando.
