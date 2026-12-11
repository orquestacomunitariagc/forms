import { renderChoicePiece } from "./choices.js";
import { buildClarification, buildFieldLabel, createEl } from "./structural.js";

export function renderGroupSelectorPiece(piece, ctx) {
    return renderChoicePiece(
        {
            ...piece,
            layout: piece.layout || "radio-stacked",
            options: piece.options || []
        },
        ctx
    );
}

/**
 * Pieza de calendario de ausencias: si Flatpickr está disponible y se aporta
 * `allowedDates` (DD/MM/YYYY), monta calendarios inline; en caso contrario
 * ofrece una entrada de fechas separadas por coma compatible con la BD.
 */
export function renderAbsenceCalendarPiece(piece, ctx) {
    const group = createEl("div", { className: "form-group", dataset: { pieceName: piece.name } });
    group.append(buildFieldLabel(piece));

    const hiddenInput = createEl("input", {
        type: "text",
        id: piece.id || piece.name,
        name: piece.name,
        placeholder: piece.placeholder || "DD/MM/YYYY, DD/MM/YYYY",
        required: Boolean(piece.required)
    });

    const calHost = createEl("div", { className: "calendars-grid" });

    if (typeof window !== "undefined" && typeof window.flatpickr === "function" && Array.isArray(piece.allowedDates) && piece.allowedDates.length > 0) {
        hiddenInput.style.display = "none";
        const selected = new Set();

        const fpInput = createEl("input", { type: "text", style: "display:none;" });
        calHost.append(fpInput);
        group.append(calHost);

        window.flatpickr(fpInput, {
            inline: true,
            mode: "multiple",
            dateFormat: "d/m/Y",
            enable: piece.allowedDates,
            locale: "es",
            onChange(_dates, dateStr) {
                selected.clear();
                dateStr.split(",").map((s) => s.trim()).filter(Boolean).forEach((d) => selected.add(d));
                const joined = Array.from(selected).join(", ");
                hiddenInput.value = joined;
                ctx.setValue(piece.name, joined);
            }
        });
    }

    hiddenInput.addEventListener("input", () => {
        hiddenInput.setCustomValidity("");
        ctx.setValue(piece.name, hiddenInput.value);
    });

    group.append(hiddenInput);

    ctx.registerField(piece, {
        element: hiddenInput,
        setDisabled(disabled) {
            hiddenInput.disabled = disabled;
            hiddenInput.required = !disabled && ctx.isRequired(piece);
            if (disabled) {
                hiddenInput.value = "";
                ctx.setValue(piece.name, "", { sync: false });
            }
        },
        setRequired(req) {
            hiddenInput.required = req;
        }
    });

    const clarification = buildClarification(piece);
    if (clarification) group.append(clarification);

    return group;
}
