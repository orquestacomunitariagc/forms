# Convocatoria Tenores y Bajos – OCGC

Formulario público de la Orquesta Comunitaria de Gran Canaria para recoger los
datos de contacto, el registro vocal (tenor, bajo o «no lo sé») y el compromiso
de asistencia a los ensayos de las personas interesadas en el proyecto
*El Señor de los Anillos*.

Es un módulo autónomo, pensado como **plantilla** para futuras convocatorias del
mismo tipo.

---

## 1. Editar el encabezado

Abre `index.html` y busca el bloque marcado como **«ENCABEZADO EDITABLE»**
(al principio del `<body>`). Dentro de ese bloque puedes cambiar libremente:

- el `<h2>` con el título de la convocatoria;
- los párrafos `.description` con la introducción y el cierre;
- la lista `.info-list` con audiciones, lugar y ensayos;
- el `<title>` y el `<meta name="description">` de la cabecera del documento.

El resto del formulario no depende de ese contenido.

## 2. Editar el horario de ensayos

Los días y franjas de ensayo viven en **`rehearsals.js`**:

```js
export const REHEARSAL_SCHEDULE = [
    { day: "Martes", time: "de 18:00 a 22:00" },
    { day: "Sábados", time: "por la mañana" }
];
```

- `day`: día de la semana (obligatorio).
- `time`: franja horaria (opcional).

Se muestran como una lista dentro de la pregunta de compromiso:

> **Martes**: de 18:00 a 22:00
> **Sábados**: por la mañana

Si añades o quitas entradas, la pregunta y el formulario se actualizan solos.

## 3. Pregunta de compromiso

La sección 3 plantea una única pregunta obligatoria:

> **¿Te comprometes a asistir regularmente a los ensayos?**
> - Sí, me comprometo a asistir con regularidad
> - No puedo comprometerme a asistir con regularidad

Si se elige **«No»**, aparece automáticamente el campo
**«Cuéntanos por qué no puedes comprometerte»**, que pasa a ser obligatorio.
Ese texto se guarda en `attendance_justification`; cuando la respuesta es «Sí»
el campo se envía como `null`.

La base de datos refuerza la regla con una restricción `check`: no se acepta una
respuesta sin compromiso y sin justificación.

## 4. Campos que se guardan

| Columna | Contenido |
|---|---|
| `full_name`, `email`, `phone` | Datos de contacto |
| `voice_type` | `Tenor`, `Bajo` o `No lo sé` |
| `previous_choir_experience` | `true` si ha cantado antes en otro coro o agrupación vocal |
| `attendance_commitment` | `true` si se compromete a asistir con regularidad |
| `attendance_justification` | Motivo cuando no puede comprometerse (`null` si sí) |
| `comments` | Observaciones opcionales |
| `data_protection_accepted` | Consentimiento RGPD |

## 5. Poner el formulario en marcha

### a) Base de datos

La migración `supabase/migrations/0006_tenores_bajos.sql` crea:

- la tabla `respuestas_tenores_bajos` (`previous_choir_experience`,
  `attendance_commitment`, `attendance_justification`, …);
- sus políticas RLS (inserción pública, lectura solo para administración);
- la fila correspondiente en `form_settings`.

Aplícala en DEV con:

```bash
npm run db:apply
```

(ese comando reaplica también el seed; para aplicar solo esta migración puedes
ejecutar el archivo desde el SQL Editor de Supabase).

### b) Registro del formulario

Ya está dado de alta en `assets/forms-registry.js` con:

```js
{
    slug: 'tenores_bajos',
    title: 'Convocatoria Tenores y Bajos',
    category: 'Coro',
    href: 'tenores_bajos/index.html',
    table: 'respuestas_tenores_bajos',
    defaultPublished: false,
    defaultAccessType: 'public'
}
```

### c) Activarlo

El formulario se crea **cerrado** (`published = false`) para que puedas revisar
el encabezado y el horario sin exponerlo en el portal. Cuando esté listo:

1. Entra en `admin.html`.
2. En **Control de Formularios**, localiza «Convocatoria Tenores y Bajos».
3. Revisa el **modo de acceso** (público, enlace de grupo o token nominal).
4. Activa el interruptor de publicación.

A partir de ahí aparecerá en la portada si el acceso es público.

## 6. Ver las respuestas

Ahora mismo el panel no tiene una pestaña dedicada para este formulario (las
pestañas de Ficha, Ensayos, Coro y Censo están hechas a medida). Las respuestas
puedes consultarlas en **Supabase → Table Editor → `respuestas_tenores_bajos`**.

Si quieres una pestaña propia en el panel (tabla, filtros y exportación), hay que
añadir una sección en `admin.html` y su lógica en `admin.js`, siguiendo el patrón
de la pestaña de Coro Infantil.

## 7. Renombrar el formulario (opcional)

Si prefieres otro slug o carpeta, cambia estos cuatro puntos de forma coordinada:

1. El nombre de la carpeta `tenores_bajos/`.
2. `SLUG` y `TABLE` al principio de `script.js`.
3. `initFormGate('tenores_bajos')` en `index.html`.
4. La entrada de `assets/forms-registry.js` y la migración SQL.

## Estructura

```text
tenores_bajos/
├── index.html       Formulario y encabezado editable
├── script.js        Validación, horario, compromiso y envío a Supabase
├── rehearsals.js    Días y franjas de ensayo (editar aquí)
├── style.css        Estilos del formulario y de la pantalla de gracias
├── thank-you.html   Confirmación tras el envío
└── README.md        Este documento
```
