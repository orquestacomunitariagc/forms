import { PIECE_TYPES } from "../../domain/piece-types.js";
import { buildClarification, buildFieldLabel, createEl } from "./structural.js";

function normalizeOptions(piece) {
    if (piece.type === PIECE_TYPES.BOOLEAN_CHOICE) {
        return [
            { value: piece.yesValue ?? "si", label: piece.yesLabel || "Sí" },
            { value: piece.noValue ?? "no", label: piece.noLabel || "No" }
        ];
    }

    if (piece.type === PIECE_TYPES.REHEARSAL_DATES_CHOICE) {
        const dates = Array.isArray(piece.dates) ? piece.dates : [];
        const opts = dates.map((d) => ({
            value: d.date,
            label: `Solo el ${d.label || d.date}`
        }));
        if (piece.allowAllOption && dates.length > 1) {
            opts.push({ value: dates.map((d) => d.date).join(", "), label: "Ambas fechas (cualquiera me viene bien)" });
        }
        if (piece.allowNoneOption) {
            opts.push({ value: "-", label: "Ninguna de las dos (no puedo asistir)" });
        }
        return opts;
    }

    return (piece.options || []).map((opt) =>
        typeof opt === "string" ? { value: opt, label: opt } : opt
    );
}

export function renderChoicePiece(piece, ctx) {
    const group = createEl("div", { className: "form-group", dataset: { pieceName: piece.name } });
    group.append(buildFieldLabel(piece));

    const options = normalizeOptions(piece);

    if (piece.layout === "select") {
        const select = createEl("select", {
            id: piece.id || piece.name,
            name: piece.name,
            required: Boolean(piece.required)
        });
        select.append(createEl("option", { value: "", textContent: piece.placeholder || "Selecciona una opción" }));
        options.forEach((opt) => {
            select.append(createEl("option", { value: opt.value, textContent: opt.label }));
        });
        select.addEventListener("change", () => {
            select.setCustomValidity("");
            ctx.setValue(piece.name, select.value);
        });
        group.append(select);

        ctx.registerField(piece, {
            element: select,
            setValue(val) {
                select.value = val;
                ctx.setValue(piece.name, select.value);
            },
            setDisabled(disabled) {
                select.disabled = disabled;
                select.required = !disabled && ctx.isRequired(piece);
                if (disabled) {
                    select.value = "";
                    ctx.setValue(piece.name, "", { sync: false });
                }
            },
            setRequired(req) {
                select.required = req;
            }
        });
    } else if (piece.type === PIECE_TYPES.MULTIPLE_CHOICE) {
        const listEl = createEl("div", { className: "checkbox-group fb-choice-list" });
        const checkboxes = [];
        options.forEach((opt, idx) => {
            const input = createEl("input", {
                type: "checkbox",
                name: piece.name,
                value: opt.value,
                id: `${piece.name}_${idx}`
            });
            input.addEventListener("change", () => {
                if (piece.exclusiveOption && opt.value === piece.exclusiveOption && input.checked) {
                    checkboxes.forEach((cb) => {
                        if (cb !== input) cb.checked = false;
                    });
                } else if (piece.exclusiveOption && input.checked) {
                    checkboxes.forEach((cb) => {
                        if (cb.value === piece.exclusiveOption) cb.checked = false;
                    });
                }
                const selected = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
                ctx.setValue(piece.name, selected);
            });
            checkboxes.push(input);
            listEl.append(
                createEl("label", { className: "checkbox-option" }, [
                    input,
                    createEl("span", { textContent: opt.label })
                ])
            );
        });
        group.append(listEl);

        ctx.registerField(piece, {
            element: checkboxes[0] || listEl,
            setDisabled(disabled) {
                checkboxes.forEach((cb) => {
                    cb.disabled = disabled;
                    if (disabled) cb.checked = false;
                });
                if (disabled) ctx.setValue(piece.name, [], { sync: false });
            },
            setRequired() {}
        });
    } else {
        const isStacked = piece.layout === "radio-stacked";
        const radioGroup = createEl("div", {
            className: isStacked ? "radio-group stacked" : "radio-group"
        });
        const radios = [];

        options.forEach((opt, idx) => {
            const input = createEl("input", {
                type: "radio",
                name: piece.name,
                value: opt.value,
                required: Boolean(piece.required && idx === 0)
            });
            input.addEventListener("change", () => {
                radios.forEach((r) => r.setCustomValidity(""));
                ctx.setValue(piece.name, input.value);
            });
            radios.push(input);
            radioGroup.append(
                createEl("label", { className: "radio-option" }, [
                    input,
                    createEl("span", { textContent: opt.label })
                ])
            );
        });

        group.append(radioGroup);

        ctx.registerField(piece, {
            element: radios[0] || radioGroup,
            setDisabled(disabled) {
                radios.forEach((r, idx) => {
                    r.disabled = disabled;
                    r.required = !disabled && idx === 0 && ctx.isRequired(piece);
                    if (disabled) {
                        r.checked = false;
                        r.setCustomValidity("");
                    }
                });
                if (disabled) ctx.setValue(piece.name, "", { sync: false });
            },
            setRequired(req) {
                if (radios[0]) radios[0].required = req;
            }
        });
    }

    const clarification = buildClarification(piece);
    if (clarification) group.append(clarification);

    return group;
}
