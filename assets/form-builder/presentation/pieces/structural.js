export function createEl(tag, attrs = {}, children = []) {
    const el = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
        if (val === undefined || val === null || val === false) continue;
        if (key === "className") el.className = val;
        else if (key === "textContent") el.textContent = val;
        else if (key === "dataset") {
            Object.entries(val).forEach(([dk, dv]) => {
                if (dv !== undefined && dv !== null) el.dataset[dk] = String(dv);
            });
        } else if (key === "style") el.style.cssText = val;
        else if (val === true) el.setAttribute(key, "");
        else el.setAttribute(key, String(val));
    }
    for (const child of children) {
        if (child === null || child === undefined) continue;
        el.append(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return el;
}

export function buildFieldLabel(piece) {
    const label = createEl("label", { for: piece.id || piece.name });
    label.append(document.createTextNode(piece.label || piece.name));
    if (piece.required || piece.requiredIf) {
        label.append(document.createTextNode(" "));
        label.append(createEl("span", { className: "required-asterisk", textContent: "*" }));
    }
    return label;
}

export function buildClarification(piece) {
    if (!piece.clarification) return null;
    return createEl("small", { className: "clarification", textContent: piece.clarification });
}

export function renderHeaderPiece(piece) {
    const header = createEl("header", { className: "form-header" });

    if (piece.logoSrc !== false) {
        const logoWrap = createEl("div", { className: "header-logo" }, [
            createEl("img", {
                src: piece.logoSrc || "../assets/logo_OCGC.png",
                alt: piece.logoAlt || "Logo OCGC"
            })
        ]);
        header.append(logoWrap);
    }

    if (piece.title) {
        header.append(createEl("h2", { textContent: piece.title }));
    }

    if (piece.description) {
        header.append(createEl("p", { className: "description", textContent: piece.description }));
    }

    if (Array.isArray(piece.infoList) && piece.infoList.length > 0) {
        const ul = createEl("ul", { className: "info-list" });
        piece.infoList.forEach((item) => {
            const span = createEl("span");
            if (item.label) {
                span.append(createEl("strong", { textContent: `${item.label}: ` }));
            }
            span.append(document.createTextNode(item.value || ""));
            ul.append(createEl("li", {}, [span]));
        });
        header.append(ul);
    }

    return header;
}

export function renderInfoBoxPiece(piece) {
    const box = createEl("div", {
        className: piece.variant === "schedule" ? "schedule-box" : "fb-info-box"
    });

    if (piece.title) {
        box.append(createEl("p", { className: "schedule-title", textContent: piece.title }));
    }

    if (Array.isArray(piece.items) && piece.items.length > 0) {
        const ul = createEl("ul", { className: "schedule-list" });
        piece.items.forEach((item) => {
            const li = createEl("li");
            if (typeof item === "string") {
                li.textContent = item;
            } else {
                if (item.day) li.append(createEl("strong", { textContent: item.day }));
                if (item.time) li.append(document.createTextNode(item.day ? `: ${item.time}` : item.time));
            }
            ul.append(li);
        });
        box.append(ul);
    }

    return box;
}

export function renderSubmitFooterPiece(piece) {
    const errorEl = createEl("div", {
        className: "form-error hidden",
        role: "alert",
        dataset: { fbError: "true" }
    });
    const submitBtn = createEl("button", {
        type: "submit",
        dataset: { fbSubmit: "true" },
        textContent: piece.submitLabel || "Enviar"
    });
    return createEl("div", { className: "form-footer" }, [errorEl, submitBtn]);
}
