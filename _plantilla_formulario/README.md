# Plantilla para Nuevos Formularios OCGC

Esta carpeta sirve como base lista para duplicar cuando necesites crear un nuevo formulario o convocatoria en el proyecto.

---

## 🚀 Cómo crear un nuevo formulario en 3 pasos:

### 1. Duplica esta carpeta
Copia la carpeta `_plantilla_formulario/` y renómbrala con el nombre de tu convocatoria en minúsculas y sin espacios (por ejemplo: `audiciones_adultos/` o `encuentro_primavera/`).

### 2. Personaliza el contenido
- **`index.html`**:
  - Cambia el título `<h2>` y la descripción.
  - Modifica los campos `<input>`, `<select>` o preguntas según lo que necesites preguntar.
  - Al final del archivo, en la llamada a `initFormGate('slug_del_formulario')`, pon el slug de tu formulario (por ejemplo: `'audiciones_adultos'`).
- **`script.js`**:
  - Configura arriba del archivo:
    ```javascript
    const FORM_SLUG = "audiciones_adultos";
    const TABLE_NAME = "inscripciones_audiciones_adultos";
    ```
  - Ajusta el objeto `payload` para que recoja los campos de tu formulario.
- **`schema.sql`**:
  - Ajusta el nombre de la tabla y las columnas, y ejecútalo en el **SQL Editor** de tu proyecto de Supabase (en Dev y Prod).

### 3. Regístralo en `assets/forms-registry.js`
Abre [assets/forms-registry.js](../assets/forms-registry.js) y añade una entrada al array `FORMS_REGISTRY`:

```javascript
{
    slug: 'audiciones_adultos',
    title: 'Audiciones Coro Adultos',
    category: 'Coro',
    description: 'Convocatoria de pruebas de voz para el coro sinfónico de la OCGC.',
    href: 'audiciones_adultos/index.html',
    table: 'inscripciones_audiciones_adultos',
    icon: '🎤',
    defaultPublished: true,
    defaultAccessType: 'public', // 'public' | 'group' | 'token'
    showInPortal: true          // false para formularios privados o nominales
}
```

### 4. Sistema de Control de Acceso y Tokens (Opcional)
Si tu formulario requiere acceso restringido:
- **`defaultAccessType: 'public'`**: Visible en la portada y accesible sin restricción mientras esté publicado.
- **`defaultAccessType: 'group'`**: Requiere enlace con token para acceder (ideal para grupos de WhatsApp). Válido para todos los miembros hasta que se desactive desde el panel de administración.
- **`defaultAccessType: 'token'`**: Requiere token nominal individual de un solo uso. Autocompleta y bloquea el nombre del destinatario, y se quema tras enviar la respuesta.

En el **Panel de Administración (`admin.html`)**, cada formulario cuenta con un selector de tipo de acceso en vivo y el botón **"🔑 Gestionar enlaces y tokens"** para generar y administrar tanto el enlace de grupo como invitaciones nominales.

¡Listo! Con estos pasos:
1. El formulario aparecerá en el **Portal Central (`index.html`)** (si `showInPortal !== false`).
2. En el **Panel de Administración (`admin.html`)** se podrá gestionar su publicación, tipo de acceso, enlaces de grupo y tokens nominales.
3. El gatekeeper (`assets/form-gate.js`) protegerá automáticamente el acceso tanto por estado de publicación como por validación de token.
