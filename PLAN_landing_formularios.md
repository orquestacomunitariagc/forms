# Documentación de Arquitectura: Portal Centralizado y Formularios Modulares OCGC

> **Estado**: Implementado en la rama `form_uni` (solo local; pendiente de despliegue)  
> **Fecha de actualización**: 2026-11-28  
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
│   ├── form-gate.js             <-- Gatekeeper universal (validación por RPC, fail-closed)
│   ├── admin-invitaciones.js    <-- Gestión de invitaciones nominativas en el panel
│   ├── config.js                <-- Configuración del programa orquestal activo
│   ├── apply-config.js          <-- Aplicador de títulos y nombres del programa
│   ├── fechas_ensayos_*.txt     <-- Fechas de ensayos del programa musical
│   ├── planificacion_*.pdf      <-- PDF de planificación descargable
│   └── lib/                     <-- Librerías compartidas del alta de miembros
│       ├── supabase-client.js   <-- Clientes público y con sesión
│       ├── validation.js        <-- DNI/NIE, teléfono, email, password, username, fecha
│       ├── catalogs.js          <-- Agrupaciones y secciones
│       ├── invites.js           <-- Validación de invitación y alta por RPC
│       └── ui.js                <-- Utilidades de UI y escape de HTML
│
├── supabase/                    <-- Migraciones y seed reproducibles
│   ├── migrations/              <-- 0001 baseline, 0002 catálogos, 0003 invitaciones,
│   │                            <-- 0004 miembros, 0005 RLS/RPC
│   ├── dev/                     <-- Funciones exclusivas de DEV (alta sin correo)
│   └── seed.sql                 <-- Formularios, tokens e invitación de prueba
│
├── scripts/                     <-- Utilidades (aplicar migraciones a DEV)
├── tests/                       <-- Unitarios (node:test) y E2E (Playwright)
│
├── asistencia/                  <-- [Módulo] Ficha de participación (Orquesta y Coro)
│   ├── index.html
│   └── script.js
│
├── ensayos_tarde/               <-- [Módulo] Ensayos de tarde (Orquesta)
│   ├── index.html
│   └── script.js
│
├── coro_infantil_ocgc/          <-- [Módulo] Inscripciones Coro Infantil (unificado)
│   ├── index.html
│   ├── script.js
│   ├── style.css
│   └── thank-you.html
│
├── registro/                    <-- [Módulo] Alta de miembros (invitación + wizard de 5 pasos)
│   ├── index.html
│   ├── script.js
│   └── registro.css
│
├── acceso/                      <-- [Módulo] Acceso de miembros y ficha propia
│   ├── index.html
│   ├── script.js
│   └── acceso.css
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
        href: 'coro_infantil_ocgc/index.html',
        table: 'inscripciones_coro_infantil',
        icon: '👶',
        defaultPublished: true,
        defaultAccessType: 'public'
    },
    {
        slug: 'registro',
        title: 'Registro de Miembro',
        category: 'Censo OCGC',
        description: 'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro (invitación nominal).',
        href: 'registro/index.html',
        table: 'miembros',
        icon: '📝',
        defaultPublished: true,
        defaultAccessType: 'invite',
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
3. **Invitación Nominal de Un Solo Uso (`access_type: 'invite'`)**:
   - El alta de miembros ya no usa tokens de `form_tokens`: se controla con la tabla
     `invitaciones_registro` y el código `?code=CODIGO` (también acepta `?t=`).
   - La invitación se valida por RPC (`validar_invitacion`) y puede llevar datos
     precargados (nombre, email, agrupación…) que el wizard muestra ya rellenos.
   - Se **quema** al completar el alta (`usada_en` / `usada_por`) y también puede
     caducar o revocarse desde el panel de administración.
   - Formulario: `registro/` (wizard de 5 pasos basado en `page.tsx`).

### Tablas de Soporte en Supabase:
- **`form_settings`**: Columnas `slug`, `title`, `description`, `published`, `closed_message`, `access_type` ('public' | 'group' | 'invite' | 'token').
- **`form_tokens`**: Tokens de grupo/nominales de los formularios clásicos. Ya **no es legible por `anon`**; el gate valida y consume mediante RPC `validar_token_formulario` / `consumir_token_formulario`.
- **`invitaciones_registro`**: Código, datos precargados, caducidad, uso y revocación.
- **`miembros`** + **`miembro_agrupaciones`**: Censo nuevo (sustituye a `miembros_ocgc`).
- **`catalogo_agrupaciones`** / **`catalogo_secciones`** y **`consentimientos_miembro`**.
- **`admin_users`**: Relación de cuentas de Auth con permisos de administración.
- Migraciones: `supabase/migrations/0001…0005`; seed en `supabase/seed.sql`.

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
- La tarjeta aparecerá en el portal `index.html` (si `access_type === 'public'`).
- Tendrá control de activación en vivo en `admin.html`.
- Contará con bloqueo automático si está cerrado o no se aporta token.

---

## 6. Conexión de Base de Datos y Entornos (Dev / Prod)

El archivo `assets/supabase-config.js` detecta automáticamente si se navega en local o en producción:

- **En local** (`localhost`, `127.0.0.1` o `file:`): Se conecta a `DEV_CONFIG` (tu proyecto de desarrollo en Supabase).
- **En producción** (GitHub Pages): Se conecta a `PROD_CONFIG` (datos reales de la orquesta).
- **Indicador en `admin.html`**: La cabecera muestra en tiempo real una insignia visual (`🛠️ BD: Desarrollo` o `🌐 Producción`) para garantizar que el equipo de gestión sepa exactamente con qué base de datos está interactuando.

---

## 7. Propuesta de Arquitectura Futura: Modo Estricto sin Landing Page Pública (Portal Ciego)

En caso de que se determine que la OCGC no debe exponer ningún catálogo o listado público de convocatorias, el sistema permite transicionar a una arquitectura de **"Portal Ciego / Zero Public Landing"**:

### Concepto
- **Sin índice público de formularios**: La raíz del dominio (`/` o `index.html`) no muestra ninguna tarjeta ni lista de formularios.
- **Acceso exclusivo por enlace directo con token**: Los usuarios únicamente pueden acceder a un formulario si disponen del enlace específico con token (`?t=TOKEN`) distribuido por la administración.

### Cambios de implementación para este modo:
1. **`index.html` raíz como Pantalla de Acceso Restringido (403)**:
   - Se sustituye el catálogo de tarjetas por una página corporativa sobria con el logo de la OCGC.
   - **Título**: *Acceso Restringido / Portal Privado*.
   - **Mensaje**: *"Este portal no dispone de acceso público directo. Para acceder a cualquier formulario o ficha, debes utilizar el enlace oficial facilitado por la coordinación de la OCGC."*
   - **Botón de salida**: Redirección a la web oficial de la organización (`https://ofgrancanaria.com`), sin enlaces internos a formularios.
2. **Gatekeeper Universal (`assets/form-gate.js`)**:
   - Todo intento de acceso directo sin token muestra la pantalla de bloqueo de acceso restringido.
   - El botón inferior de retorno cambia de *"← Volver a la portada"* a *"Ir a la web de la OCGC"* (o redirige automáticamente a la raíz de acceso restringido).
3. **Panel de Administración (`admin.html`)**:
   - Se retira el botón de cabecera `"🌐 Ver Portal"`.
   - Se mantiene intacto el acceso al panel administrativo en su ruta dedicada (`admin.html`).
   - Los administradores generan y distribuyen exclusivamente los enlaces con token (grupo o nominal).

### Ventajas de este enfoque:
- **Máxima confidencialidad**: Los usuarios externos o motores de búsqueda no pueden inspeccionar qué convocatorias o encuestas internas existen.
- **Prevención de accesos accidentales**: Nadie puede enviar respuestas sin que su enlace haya sido emitido y autorizado previamente en la base de datos.
- **Simplicidad para el usuario final**: Los integrantes de la orquesta o coro solo reciben un enlace directo de WhatsApp o correo que les lleva directamente a su formulario sin pasos intermedios.
