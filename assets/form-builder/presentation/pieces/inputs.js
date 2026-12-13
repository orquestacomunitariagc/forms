import { PIECE_TYPES } from "../../domain/piece-types.js";
import { computeAgeAtDate } from "../../domain/validation.js";
import { validateIdentityDocument, validateDniNie } from "../../../lib/validation.js";
import { buildClarification, buildFieldLabel, createEl } from "./structural.js";

export function renderInputPiece(piece, ctx) {
    const group = createEl("div", { className: "form-group", dataset: { pieceName: piece.name } });
    group.append(buildFieldLabel(piece));

    const id = piece.id || piece.name;

    if (piece.type === PIECE_TYPES.LONG_TEXT) {
        const textarea = createEl("textarea", {
            id,
            name: piece.name,
            rows: piece.rows || 3,
            maxlength: piece.maxLength,
            placeholder: piece.placeholder || "",
            required: Boolean(piece.required)
        });
        textarea.addEventListener("input", () => {
            textarea.setCustomValidity("");
            ctx.setValue(piece.name, textarea.value);
        });
        group.append(textarea);
        ctx.registerField(piece, {
            element: textarea,
            setDisabled(disabled) {
                textarea.disabled = disabled;
                textarea.required = !disabled && ctx.isRequired(piece);
                if (disabled) {
                    textarea.value = "";
                    textarea.setCustomValidity("");
                    ctx.setValue(piece.name, "", { sync: false });
                }
            },
            setRequired(req) {
                textarea.required = req;
            }
        });
    } else {
        const typeMap = {
            [PIECE_TYPES.SHORT_TEXT]: "text",
            [PIECE_TYPES.EMAIL]: "email",
            [PIECE_TYPES.TEL]: "tel",
            [PIECE_TYPES.DNI]: "text",
            [PIECE_TYPES.DATE]: "date"
        };

        const isDni = piece.type === PIECE_TYPES.DNI;

        const input = createEl("input", {
            type: typeMap[piece.type] || "text",
            id,
            name: piece.name,
            autocomplete: piece.autocomplete,
            autocapitalize: isDni ? "characters" : piece.autocapitalize,
            spellcheck: isDni ? "false" : undefined,
            inputmode: piece.type === PIECE_TYPES.TEL ? "tel" : piece.inputMode,
            placeholder: piece.placeholder || (isDni ? "Ej. 12345678A o Pasaporte" : ""),
            maxlength: piece.maxLength ?? (isDni ? 20 : undefined),
            max: piece.type === PIECE_TYPES.DATE && piece.maxToday ? new Date().toISOString().slice(0, 10) : piece.max,
            min: piece.min,
            required: Boolean(piece.required)
        });

        input.addEventListener("input", () => {
            input.setCustomValidity("");
            ctx.setValue(piece.name, input.value);
        });

        if (isDni) {
            input.addEventListener("blur", () => {
                const raw = input.value.trim();
                if (!raw) {
                    input.setCustomValidity("");
                    return;
                }
                const res = piece.strictDni ? validateDniNie(raw) : validateIdentityDocument(raw);
                if (res.valid) {
                    input.value = res.value;
                    input.setCustomValidity("");
                    ctx.setValue(piece.name, res.value, { sync: false });
                } else {
                    input.setCustomValidity(res.message);
                }
            });
        }

        if (piece.type === PIECE_TYPES.DATE && piece.linkedAgeField) {
            input.addEventListener("change", () => {
                const age = computeAgeAtDate(input.value, piece.referenceDate);
                if (age !== null) {
                    ctx.setExternalFieldValue(piece.linkedAgeField, String(age));
                }
            });
        }

        group.append(input);
        ctx.registerField(piece, {
            element: input,
            setDisabled(disabled) {
                input.disabled = disabled;
                input.required = !disabled && ctx.isRequired(piece);
                if (disabled) {
                    input.value = "";
                    input.setCustomValidity("");
                    ctx.setValue(piece.name, "", { sync: false });
                }
            },
            setRequired(req) {
                input.required = req;
            }
        });
    }

    const clarification = buildClarification(piece);
    if (clarification) group.append(clarification);

    return group;
}
