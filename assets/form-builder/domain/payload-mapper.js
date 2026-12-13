import { PIECE_TYPES, isInputPiece, walkPieces } from "./piece-types.js";
import { isPieceVisible } from "./conditions.js";
import { normalizeDni } from "../../lib/validation.js";

function normalizePieceOutput(piece, rawValue) {
    if (piece.type === PIECE_TYPES.BOOLEAN_CHOICE) {
        const yesVal = piece.yesValue ?? "si";
        return rawValue === true || rawValue === yesVal;
    }

    if (piece.type === PIECE_TYPES.CONSENT_CHECKBOX || piece.type === PIECE_TYPES.PDF_ACKNOWLEDGEMENT) {
        return Boolean(rawValue);
    }

    if (piece.type === PIECE_TYPES.MULTIPLE_CHOICE) {
        const list = Array.isArray(rawValue) ? rawValue : [];
        if (piece.valueType === "array") return list;
        return list.length > 0 ? list.join(", ") : (piece.emptyFallback ?? null);
    }

    if (rawValue === null || rawValue === undefined) {
        return piece.emptyFallback ?? null;
    }

    const trimmed = typeof rawValue === "string" ? rawValue.trim() : rawValue;
    if (trimmed === "") {
        return piece.nullIfEmpty === false ? "" : (piece.emptyFallback ?? null);
    }

    if (piece.valueType === "number") {
        const num = Number(trimmed);
        return Number.isNaN(num) ? null : num;
    }

    if (piece.type === PIECE_TYPES.DNI) {
        return normalizeDni(trimmed);
    }

    return trimmed;
}

/**
 * Construye el objeto listo para insertar en la tabla SQL del formulario,
 * respetando visibilidad condicional (`omitWhenHidden` / `persist: false`).
 */
export function buildSubmissionPayload(schema, values = {}) {
    const payload = {};

    for (const { piece, conditions } of walkPieces(schema?.pieces)) {
        if (!isInputPiece(piece)) continue;
        if (piece.persist === false) continue;

        const visible = isPieceVisible(conditions, values);
        const col = piece.column || piece.name;

        if (!visible) {
            if (piece.omitWhenHidden) continue;
            payload[col] = piece.hiddenValue ?? null;
            continue;
        }

        payload[col] = normalizePieceOutput(piece, values[piece.name]);
    }

    return payload;
}
