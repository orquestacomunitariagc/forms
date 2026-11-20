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
    defaultPublished: true
}
```

¡Listo! Con estos 3 pasos:
1. El formulario aparecerá automáticamente en el **Portal Central (`index.html`)** con su tarjeta, descripción y botón de acceso.
2. En el **Panel de Administración (`admin.html`)** aparecerá en la sección de control con su interruptor para activarlo o desactivarlo en vivo y su enlace para compartir.
3. Si el formulario está desactivado, el gatekeeper bloqueará el acceso y mostrará la pantalla de convocatoria cerrada automáticamente.
