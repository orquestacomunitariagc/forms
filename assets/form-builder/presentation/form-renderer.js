import { PIECE_TYPES, validateFormSchema } from "../domain/piece-types.js";
import { evaluateCondition, isPieceVisible } from "../domain/conditions.js";
import { submitForm } from "../application/submit-form.usecase.js";
import {
    createEl,
    renderHeaderPiece,
    renderInfoBoxPiece,
    renderSubmitFooterPiece
} from "./pieces/structural.js";
import { renderInputPiece } from "./pieces/inputs.js";
import { renderChoicePiece } from "./pieces/choices.js";
import {
    renderConsentPiece,
    renderPdfAcknowledgementPiece
} from "./pieces/consent-and-pdf.js";
import {
    renderAbsenceCalendarPiece,
    renderGroupSelectorPiece
} from "./pieces/ocgc-domain.js";

function renderPieceNode(piece, ctx) {
    switch (piece.type) {
        case PIECE_TYPES.HEADER:
            return renderHeaderPiece(piece);
        case PIECE_TYPES.INFO_BOX:
        case PIECE_TYPES.SCHEDULE_BOX:
            return renderInfoBoxPiece(piece);
        case PIECE_TYPES.SUBMIT_FOOTER:
            return renderSubmitFooterPiece(piece);
        case PIECE_TYPES.SECTION: {
            const section = createEl("section", {
                className: "form-section",
                id: piece.id
            });
            if (piece.title) {
                section.append(createEl("h4", { textContent: piece.title }));
            }
            if (piece.description) {
                section.append(createEl("p", { className: "clarification", textContent: piece.description }));
            }
            (piece.children || []).forEach((child) => {
                const node = renderPieceWithVisibility(child, ctx, section);
                if (node) section.append(node);
            });
            return section;
        }
        case PIECE_TYPES.SHORT_TEXT:
        case PIECE_TYPES.EMAIL:
        case PIECE_TYPES.TEL:
        case PIECE_TYPES.DNI:
        case PIECE_TYPES.DATE:
        case PIECE_TYPES.LONG_TEXT:
            return renderInputPiece(piece, ctx);
        case PIECE_TYPES.SINGLE_CHOICE:
        case PIECE_TYPES.BOOLEAN_CHOICE:
        case PIECE_TYPES.MULTIPLE_CHOICE:
        case PIECE_TYPES.REHEARSAL_DATES_CHOICE:
            return renderChoicePiece(piece, ctx);
        case PIECE_TYPES.CONSENT_CHECKBOX:
            return renderConsentPiece(piece, ctx);
        case PIECE_TYPES.PDF_ACKNOWLEDGEMENT:
            return renderPdfAcknowledgementPiece(piece, ctx);
        case PIECE_TYPES.GROUP_SELECTOR:
            return renderGroupSelectorPiece(piece, ctx);
        case PIECE_TYPES.ABSENCE_CALENDAR:
            return renderAbsenceCalendarPiece(piece, ctx);
        default:
            return null;
    }
}

function renderPieceWithVisibility(piece, ctx, parentContainer, inheritedConditions = []) {
    const node = renderPieceNode(piece, ctx);
    if (!node) return null;

    const conditions = piece.showIf
        ? [...inheritedConditions, piece.showIf]
        : inheritedConditions;

    if (conditions.length > 0 || piece.showIf) {
        ctx.registerConditionalNode({
            piece,
            node,
            conditions
        });
    }

    return node;
}

/**
 * Monta un formulario modular a partir de su esquema declarativo.
 */
export async function mountModularForm({
    root,
    schema,
    repositoryPort,
    gatePort
}) {
    const check = validateFormSchema(schema);
    if (!check.valid) {
        throw new Error(`Esquema inválido: ${check.errors.join(" ")}`);
    }

    const values = {};
    const fieldControllers = new Map();
    const conditionalNodes = [];

    let isSyncing = false;

    const ctx = {
        setValue(name, value, { sync = true } = {}) {
            values[name] = value;
            if (sync && !isSyncing) {
                syncVisibilityAndRequirements();
            }
        },
        setExternalFieldValue(name, value) {
            const ctrl = fieldControllers.get(name);
            if (ctrl && typeof ctrl.setValue === "function") {
                ctrl.setValue(value);
            } else {
                values[name] = value;
            }
        },
        isRequired(piece) {
            return Boolean(
                piece.required ||
                (piece.requiredIf && evaluateCondition(piece.requiredIf, values))
            );
        },
        registerField(piece, controller) {
            fieldControllers.set(piece.name, { piece, ...controller });
            if (!(piece.name in values)) {
                values[piece.name] = piece.defaultValue ?? "";
            }
        },
        registerConditionalNode(entry) {
            conditionalNodes.push(entry);
        }
    };

    function syncVisibilityAndRequirements() {
        if (isSyncing) return;
        isSyncing = true;
        try {
            for (const { node, conditions } of conditionalNodes) {
                const visible = isPieceVisible(conditions, values);
                node.classList.toggle("hidden", !visible);

                const affectedFields = node.matches("[data-piece-name]")
                    ? [node.dataset.pieceName]
                    : [...node.querySelectorAll("[data-piece-name]")].map((el) => el.dataset.pieceName);

                affectedFields.forEach((fieldName) => {
                    const ctrl = fieldControllers.get(fieldName);
                    if (ctrl && typeof ctrl.setDisabled === "function") {
                        ctrl.setDisabled(!visible);
                    }
                });
            }

            for (const [, ctrl] of fieldControllers) {
                if (typeof ctrl.setRequired === "function" && ctrl.piece.requiredIf) {
                    ctrl.setRequired(ctx.isRequired(ctrl.piece));
                }
            }
        } finally {
            isSyncing = false;
        }
    }

    const container = createEl("div", { className: "container" });
    const formEl = createEl("form", {
        id: schema.formId || "modularForm",
        autocomplete: "on",
        style: gatePort && typeof gatePort.init === "function" ? "display: none;" : undefined
    });

    (schema.pieces || []).forEach((piece) => {
        if (piece.type === PIECE_TYPES.HEADER) {
            const headerNode = renderHeaderPiece(piece);
            container.append(headerNode);
            return;
        }
        const node = renderPieceWithVisibility(piece, ctx, formEl);
        if (node) formEl.append(node);
    });

    const hasFooter = (schema.pieces || []).some((p) => p.type === PIECE_TYPES.SUBMIT_FOOTER);
    if (!hasFooter) {
        formEl.append(renderSubmitFooterPiece({ submitLabel: schema.submitLabel || "Enviar" }));
    }

    container.append(formEl);
    root.replaceChildren(container);

    syncVisibilityAndRequirements();

    const errorEl = formEl.querySelector("[data-fb-error]");
    const submitBtn = formEl.querySelector("[data-fb-submit]");
    const defaultSubmitLabel = submitBtn ? submitBtn.textContent : "Enviar";

    function showError(msg) {
        if (!errorEl) return;
        errorEl.textContent = msg;
        errorEl.classList.remove("hidden");
    }

    function hideError() {
        if (!errorEl) return;
        errorEl.textContent = "";
        errorEl.classList.add("hidden");
    }

    formEl.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideError();

        if (!formEl.checkValidity()) {
            formEl.reportValidity();
            return;
        }

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = schema.submittingLabel || "Enviando…";
        }

        const result = await submitForm({
            schema,
            values: { ...values },
            gatePort,
            repositoryPort
        });

        if (!result.ok) {
            if (result.stage === "validation" && result.errors) {
                const firstMsg = Object.values(result.errors)[0];
                if (firstMsg) showError(firstMsg);
                const firstName = Object.keys(result.errors)[0];
                const ctrl = fieldControllers.get(firstName);
                if (ctrl?.element && typeof ctrl.element.focus === "function") {
                    ctrl.element.setCustomValidity?.(firstMsg);
                    ctrl.element.reportValidity?.();
                    ctrl.element.focus();
                }
            } else if (result.stage === "repository") {
                console.error("[form-builder] Error guardando respuesta:", result.error);
                showError("No hemos podido registrar tu respuesta. Inténtalo de nuevo en unos minutos.");
            }
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = defaultSubmitLabel;
            }
        }
    });

    if (gatePort && typeof gatePort.init === "function") {
        await gatePort.init(schema.slug);
    }

    return { form: formEl, getValues: () => ({ ...values }) };
}
