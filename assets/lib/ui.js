export function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function clearFieldErrors(container) {
    container.querySelectorAll(".field-error").forEach(el => el.remove());
    container.querySelectorAll("[aria-invalid='true']").forEach(el => {
        el.setAttribute("aria-invalid", "false");
        el.classList.remove("input-invalid");
    });
}

export function showFieldError(field, message) {
    if (!field) return;
    field.setAttribute("aria-invalid", "true");
    field.classList.add("input-invalid");
    const error = document.createElement("p");
    error.className = "field-error";
    error.setAttribute("role", "alert");
    error.textContent = message;
    const wrapper = field.closest(".form-group") || field.parentElement;
    wrapper.appendChild(error);
}

export function showStatus(element, message, type = "error") {
    if (!element) return;
    element.textContent = message;
    element.className = `status-message status-${type}`;
    element.hidden = !message;
}

export function clearStatus(element) {
    if (!element) return;
    element.textContent = "";
    element.hidden = true;
    element.className = "status-message";
}

export function focusFirstInvalid(container) {
    const invalid = container.querySelector("[aria-invalid='true']");
    if (invalid && typeof invalid.focus === "function") {
        invalid.focus();
    }
}
