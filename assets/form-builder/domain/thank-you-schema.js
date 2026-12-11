/**
 * Validación estructural pura del esquema de la pantalla de confirmación (`thank-you`).
 * Capa de Dominio: sin dependencias de DOM ni infraestructura.
 */
export function validateThankYouSchema(schema) {
    const errors = [];
    if (!schema || typeof schema !== "object") {
        return { valid: false, errors: ["El esquema de confirmación debe ser un objeto."] };
    }
    if (!schema.title || typeof schema.title !== "string") {
        errors.push("Falta `title` válido en el esquema de confirmación.");
    }
    const hasMessage = typeof schema.message === "string" && schema.message.trim().length > 0;
    const hasParagraphs = Array.isArray(schema.paragraphs) && schema.paragraphs.length > 0;
    if (!hasMessage && !hasParagraphs) {
        errors.push("El esquema de confirmación requiere `message` o `paragraphs`.");
    }
    return { valid: errors.length === 0, errors };
}
