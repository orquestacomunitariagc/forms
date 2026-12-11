import { validateThankYouSchema } from "../domain/thank-you-schema.js";
import { createEl, renderHeaderPiece } from "./pieces/structural.js";

/**
 * Monta una pantalla de confirmación modular a partir de su esquema declarativo.
 */
export function mountThankYouPage({ root, schema }) {
    const check = validateThankYouSchema(schema);
    if (!check.valid) {
        throw new Error(`Esquema de confirmación inválido: ${check.errors.join(" ")}`);
    }

    const container = createEl("div", { className: "container" });

    container.append(
        renderHeaderPiece({
            logoSrc: schema.logoSrc,
            logoAlt: schema.logoAlt
        })
    );

    const content = createEl("div", { className: "success-content" });
    content.append(
        createEl("div", {
            className: "success-icon",
            textContent: schema.icon || "✓"
        })
    );
    content.append(
        createEl("h2", {
            className: "thank-you-title",
            textContent: schema.title
        })
    );

    const paragraphs = Array.isArray(schema.paragraphs)
        ? schema.paragraphs
        : [schema.message];

    paragraphs.filter(Boolean).forEach((text) => {
        content.append(createEl("p", { className: "thank-you-text", textContent: text }));
    });

    if (schema.nextStep) {
        const box = createEl("div", { className: "thank-you-box" });
        if (typeof schema.nextStep === "string") {
            box.textContent = schema.nextStep;
        } else {
            if (schema.nextStep.label) {
                box.append(createEl("strong", { textContent: `${schema.nextStep.label}: ` }));
            }
            if (schema.nextStep.text) {
                box.append(document.createTextNode(schema.nextStep.text));
            }
        }
        content.append(box);
    }

    if (schema.footnote !== false) {
        content.append(
            createEl("p", {
                className: "thank-you-footnote",
                textContent: schema.footnote || "Ya puedes cerrar esta pestaña."
            })
        );
    }

    container.append(content);
    root.replaceChildren(container);
}
