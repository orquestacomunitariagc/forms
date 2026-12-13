import { PIECE_TYPES, isInputPiece, walkPieces } from "./piece-types.js";
import { evaluateCondition, isPieceVisible } from "./conditions.js";
import {
    validateBirthDate,
    validateDniNie,
    validateEmail,
    validateIdentityDocument,
    validateRequired,
    validateUsername
} from "../../lib/validation.js";

function countDigits(value) {
    return (String(value ?? "").match(/\d/g) || []).length;
}

function isEmptyValue(value) {
    if (value === null || value === undefined) return true;
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === "boolean") return value === false;
    return String(value).trim() === "";
}

/**
 * Calcula la edad cumplida en una fecha de referencia (`YYYY-MM-DD` o Date).
 */
export function computeAgeAtDate(birthDateIso, referenceDate) {
    if (!birthDateIso) return null;
    const parts = String(birthDateIso).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

    const [year, month, day] = parts;
    const ref = referenceDate instanceof Date
        ? referenceDate
        : referenceDate
            ? new Date(referenceDate)
            : new Date();
    if (Number.isNaN(ref.getTime())) return null;

    let age = ref.getFullYear() - year;
    const beforeBirthday =
        ref.getMonth() < month - 1 ||
        (ref.getMonth() === month - 1 && ref.getDate() < day);
    if (beforeBirthday) age -= 1;
    return age;
}

/**
 * Valida una única pieza visible dado el estado completo de `values`.
 * Devuelve `{ valid: boolean, message?: string }`.
 */
export function validatePieceValue(piece, values) {
    const rawValue = values[piece.name];
    const isRequired = Boolean(
        piece.required ||
        (piece.requiredIf && evaluateCondition(piece.requiredIf, values))
    );

    if (piece.type === PIECE_TYPES.CONSENT_CHECKBOX || piece.type === PIECE_TYPES.PDF_ACKNOWLEDGEMENT) {
        if (isRequired && rawValue !== true) {
            return {
                valid: false,
                message: piece.requiredMessage || `Debes marcar "${piece.label || "esta casilla"}" para continuar.`
            };
        }
        return { valid: true };
    }

    if (piece.type === PIECE_TYPES.MULTIPLE_CHOICE) {
        const list = Array.isArray(rawValue) ? rawValue : [];
        const min = piece.minSelected ?? (isRequired ? 1 : 0);
        if (list.length < min) {
            return {
                valid: false,
                message: piece.requiredMessage || `Selecciona al menos ${min} opción(es) en "${piece.label}".`
            };
        }
        if (piece.maxSelected && list.length > piece.maxSelected) {
            return {
                valid: false,
                message: `Selecciona como máximo ${piece.maxSelected} opción(es) en "${piece.label}".`
            };
        }
        return { valid: true };
    }

    if (isEmptyValue(rawValue)) {
        if (isRequired) {
            return {
                valid: false,
                message: piece.requiredMessage || `El campo "${piece.label || piece.name}" es obligatorio.`
            };
        }
        return { valid: true };
    }

    const text = String(rawValue).trim();

    if (piece.type === PIECE_TYPES.EMAIL) {
        const res = validateEmail(text);
        if (!res.valid) return res;
        if (piece.confirmField && text.toLowerCase() !== String(values[piece.confirmField] ?? "").trim().toLowerCase()) {
            return { valid: false, message: "Los correos electrónicos no coinciden." };
        }
        return { valid: true };
    }

    if (piece.type === PIECE_TYPES.TEL) {
        const minDigits = piece.minDigits ?? 9;
        if (countDigits(text) < minDigits) {
            return {
                valid: false,
                message: `Introduce un teléfono válido (al menos ${minDigits} dígitos).`
            };
        }
        return { valid: true };
    }

    if (piece.type === PIECE_TYPES.DNI) {
        return piece.strictDni ? validateDniNie(text) : validateIdentityDocument(text);
    }

    if (piece.type === PIECE_TYPES.DATE) {
        return validateBirthDate(text, {
            minAge: piece.minAge ?? 0,
            maxAge: piece.maxAge ?? 120
        });
    }

    if (piece.type === PIECE_TYPES.SHORT_TEXT && piece.validator) {
        if (piece.validator === "dniNie") return validateDniNie(text);
        if (piece.validator === "username") return validateUsername(text);
        if (piece.validator === "required") return validateRequired(text, piece.requiredMessage || "Campo obligatorio.");
    }

    if (piece.maxLength && text.length > piece.maxLength) {
        return {
            valid: false,
            message: `El campo "${piece.label || piece.name}" no puede superar ${piece.maxLength} caracteres.`
        };
    }

    return { valid: true };
}

/**
 * Valida todas las piezas visibles del esquema.
 * Devuelve `{ valid: boolean, errors: Record<string, string> }`.
 */
export function validateFormValues(schema, values = {}) {
    const errors = {};
    for (const { piece, conditions } of walkPieces(schema?.pieces)) {
        if (!isInputPiece(piece)) continue;
        if (!isPieceVisible(conditions, values)) continue;

        const res = validatePieceValue(piece, values);
        if (!res.valid) {
            errors[piece.name] = res.message;
        }
    }
    return {
        valid: Object.keys(errors).length === 0,
        errors
    };
}
