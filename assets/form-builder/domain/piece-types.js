/**
 * Catálogo oficial de tipos de piezas soportadas por el motor modular.
 * Capa de Dominio: sin dependencias del DOM ni de infraestructura.
 */
export const PIECE_TYPES = Object.freeze({
    HEADER: "header",
    SECTION: "section",
    INFO_BOX: "info_box",
    SCHEDULE_BOX: "schedule_box",
    SHORT_TEXT: "short_text",
    EMAIL: "email",
    TEL: "tel",
    DNI: "dni",
    DATE: "date",
    LONG_TEXT: "long_text",
    SINGLE_CHOICE: "single_choice",
    BOOLEAN_CHOICE: "boolean_choice",
    MULTIPLE_CHOICE: "multiple_choice",
    CONSENT_CHECKBOX: "consent_checkbox",
    PDF_ACKNOWLEDGEMENT: "pdf_acknowledgement",
    GROUP_SELECTOR: "group_selector",
    ABSENCE_CALENDAR: "absence_calendar",
    REHEARSAL_DATES_CHOICE: "rehearsal_dates_choice",
    SUBMIT_FOOTER: "submit_footer"
});

const VALID_TYPE_SET = new Set(Object.values(PIECE_TYPES));

const NON_INPUT_TYPES = new Set([
    PIECE_TYPES.HEADER,
    PIECE_TYPES.SECTION,
    PIECE_TYPES.INFO_BOX,
    PIECE_TYPES.SCHEDULE_BOX,
    PIECE_TYPES.SUBMIT_FOOTER
]);

export function isInputPiece(piece) {
    return Boolean(piece && !NON_INPUT_TYPES.has(piece.type) && piece.name);
}

/**
 * Recorre el árbol de piezas (secciones y bloques) devolviendo cada pieza junto
 * con las condiciones heredadas de sus contenedores padre.
 */
export function walkPieces(pieces, inheritedConditions = []) {
    const result = [];
    for (const piece of pieces || []) {
        if (!piece) continue;
        const conditions = piece.showIf
            ? [...inheritedConditions, piece.showIf]
            : inheritedConditions;

        result.push({ piece, conditions });

        if (Array.isArray(piece.children) && piece.children.length > 0) {
            result.push(...walkPieces(piece.children, conditions));
        }
    }
    return result;
}

/**
 * Valida estructuralmente la definición declarativa de un formulario.
 * Devuelve { valid: boolean, errors: string[] }.
 */
export function validateFormSchema(schema) {
    const errors = [];
    if (!schema || typeof schema !== "object") {
        return { valid: false, errors: ["El esquema del formulario debe ser un objeto."] };
    }
    if (!schema.slug || typeof schema.slug !== "string") {
        errors.push("Falta `slug` válido en el esquema del formulario.");
    }
    if (!schema.table || typeof schema.table !== "string") {
        errors.push("Falta `table` válida en el esquema del formulario.");
    }
    if (!Array.isArray(schema.pieces) || schema.pieces.length === 0) {
        errors.push("El esquema debe incluir al menos una pieza en `pieces`.");
        return { valid: false, errors };
    }

    const seenNames = new Set();
    for (const { piece } of walkPieces(schema.pieces)) {
        if (!VALID_TYPE_SET.has(piece.type)) {
            errors.push(`Tipo de pieza desconocido: "${piece.type}".`);
            continue;
        }
        if (piece.name) {
            if (seenNames.has(piece.name)) {
                errors.push(`Nombre de campo duplicado: "${piece.name}".`);
            }
            seenNames.add(piece.name);
        }
        if (
            (piece.type === PIECE_TYPES.SINGLE_CHOICE || piece.type === PIECE_TYPES.MULTIPLE_CHOICE) &&
            !Array.isArray(piece.options) &&
            !piece.dataSource
        ) {
            errors.push(`La pieza "${piece.name || piece.type}" requiere \`options\` o \`dataSource\`.`);
        }
    }

    return { valid: errors.length === 0, errors };
}
