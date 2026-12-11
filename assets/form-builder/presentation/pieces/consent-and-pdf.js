import { buildFieldLabel, createEl } from "./structural.js";

export function renderConsentPiece(piece, ctx) {
    const group = createEl("div", { className: "form-group", dataset: { pieceName: piece.name } });
    if (piece.label) {
        group.append(buildFieldLabel(piece));
    }

    const checkbox = createEl("input", {
        type: "checkbox",
        id: piece.id || piece.name,
        name: piece.name,
        required: Boolean(piece.required)
    });

    checkbox.addEventListener("change", () => {
        checkbox.setCustomValidity("");
        ctx.setValue(piece.name, checkbox.checked);
    });

    const optionLabel = createEl("label", { className: "checkbox-option" }, [
        checkbox,
        createEl("span", { textContent: piece.text || piece.label || "" })
    ]);
    group.append(optionLabel);

    ctx.registerField(piece, {
        element: checkbox,
        setDisabled(disabled) {
            checkbox.disabled = disabled;
            checkbox.required = !disabled && ctx.isRequired(piece);
            if (disabled) {
                checkbox.checked = false;
                ctx.setValue(piece.name, false, { sync: false });
            }
        },
        setRequired(req) {
            checkbox.required = req;
        }
    });

    return group;
}

export function renderPdfAcknowledgementPiece(piece, ctx) {
    const wrapper = createEl("div", { className: "form-group fb-pdf-ack", dataset: { pieceName: piece.name } });

    const infoLine = createEl("p", { style: "margin-bottom: 12px;" });
    if (piece.promptText) {
        infoLine.append(document.createTextNode(`${piece.promptText} `));
    }

    const openLink = createEl("a", {
        href: piece.pdfUrl || "#",
        target: "_blank",
        rel: "noopener",
        className: "btn-link",
        textContent: piece.buttonLabel || "Abrir documento PDF"
    });
    infoLine.append(openLink);
    wrapper.append(infoLine);

    const checkbox = createEl("input", {
        type: "checkbox",
        id: piece.id || piece.name,
        name: piece.name,
        required: Boolean(piece.required)
    });

    if (piece.requireOpenFirst) {
        checkbox.disabled = true;
        openLink.addEventListener("click", () => {
            checkbox.disabled = false;
        });
    }

    checkbox.addEventListener("change", () => {
        checkbox.setCustomValidity("");
        ctx.setValue(piece.name, checkbox.checked);
    });

    wrapper.append(
        createEl("label", { className: "checkbox-option" }, [
            checkbox,
            createEl("span", { textContent: piece.checkboxLabel || "He leído el documento" })
        ])
    );

    ctx.registerField(piece, {
        element: checkbox,
        setDisabled(disabled) {
            checkbox.disabled = disabled;
            checkbox.required = !disabled && ctx.isRequired(piece);
            if (disabled) {
                checkbox.checked = false;
                ctx.setValue(piece.name, false, { sync: false });
            }
        },
        setRequired(req) {
            checkbox.required = req;
        }
    });

    return wrapper;
}
