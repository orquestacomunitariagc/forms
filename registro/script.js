import { isLocalEnvironment } from "../assets/supabase-config.js";
import { supabaseAuth } from "../assets/lib/supabase-client.js";
import { loadCatalogos, findAgrupacion, findSeccion } from "../assets/lib/catalogs.js";
import { getFormSettings } from "../assets/forms-registry.js?v=5";
import {
    validateInvite,
    inviteErrorMessage,
    usernameAvailable,
    registerMemberLocal,
    registerMember,
    signUpMember,
    signInMember,
    getMemberSession
} from "../assets/lib/invites.js?v=2";
import {
    ISLAS_CANARIAS,
    normalizeDni,
    normalizePhone,
    normalizeText,
    validateBirthDate,
    validateConfirmEmail,
    validateConfirmPassword,
    validateDniNie,
    validateEmail,
    validateIsla,
    validatePassword,
    validatePhone,
    validateRequired,
    validateUsername
} from "../assets/lib/validation.js";
import {
    clearFieldErrors,
    clearStatus,
    escapeHtml,
    focusFirstInvalid,
    showFieldError,
    showStatus
} from "../assets/lib/ui.js";

const DRAFT_KEY = "ocgc-registro-draft-v1";
const PENDING_KEY = "ocgc-registro-pending-v1";
const PENDING_TTL_MS = 48 * 60 * 60 * 1000;

const state = {
    step: 0,
    inviteCode: "",
    invite: null,
    catalogos: [],
    usernameStatus: null,
    usernameTimer: null,
    form: emptyForm()
};

const els = {
    loadingCard: document.getElementById("loadingCard"),
    gateCard: document.getElementById("gateCard"),
    wizardCard: document.getElementById("wizardCard"),
    successCard: document.getElementById("successCard"),
    confirmCard: document.getElementById("confirmCard"),
    closedCard: document.getElementById("closedCard"),
    closedMessage: document.getElementById("closedMessage"),
    confirmEmailText: document.getElementById("confirmEmailText"),
    inviteForm: document.getElementById("inviteForm"),
    inviteCode: document.getElementById("inviteCode"),
    gateStatus: document.getElementById("gateStatus"),
    wizardForm: document.getElementById("wizardForm"),
    stepContent: document.getElementById("stepContent"),
    stepIndicator: document.getElementById("stepIndicator"),
    progressBar: document.getElementById("progressBar"),
    progressFill: document.getElementById("progressFill"),
    statusMessage: document.getElementById("statusMessage"),
    backBtn: document.getElementById("backBtn"),
    nextBtn: document.getElementById("nextBtn"),
    successText: document.getElementById("successText")
};

function emptyForm() {
    return {
        firstName: "",
        surname: "",
        dni: "",
        dob: "",
        phone: "",
        email: "",
        emailConfirm: "",
        isla: "",
        municipio: "",
        empadronamiento: "",
        hasCertificate: false,
        certificateType: "",
        agrupaciones: [{ agrupacionId: "", seccionId: "" }],
        trabajo: "",
        estudios: "",
        username: "",
        password: "",
        passwordConfirm: "",
        consent: false
    };
}

function loadDraft() {
    try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        const draft = JSON.parse(raw);
        if (draft && draft.form && typeof draft.form === "object") {
            state.form = { ...emptyForm(), ...draft.form };
            state.form.password = "";
            state.form.passwordConfirm = "";
            state.form.consent = false;
            if (!Array.isArray(state.form.agrupaciones) || state.form.agrupaciones.length === 0) {
                state.form.agrupaciones = [{ agrupacionId: "", seccionId: "" }];
            }
        }
        if (draft.inviteCode) {
            state.inviteCode = draft.inviteCode;
            els.inviteCode.value = draft.inviteCode;
        }
    } catch {
        sessionStorage.removeItem(DRAFT_KEY);
    }
}

function saveDraft() {
    try {
        const { password, passwordConfirm, consent, ...safeForm } = state.form;
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
            inviteCode: state.inviteCode,
            form: safeForm
        }));
    } catch {
        /* sessionStorage puede estar bloqueado */
    }
}

function savePending(code, payload) {
    try {
        localStorage.setItem(PENDING_KEY, JSON.stringify({
            code,
            payload,
            savedAt: Date.now()
        }));
    } catch {
        /* localStorage puede estar bloqueado */
    }
}

function readPending(code) {
    try {
        const raw = localStorage.getItem(PENDING_KEY);
        if (!raw) return null;
        const entry = JSON.parse(raw);
        if (!entry || entry.code !== code || !entry.payload) return null;
        if (!entry.savedAt || Date.now() - entry.savedAt > PENDING_TTL_MS) {
            localStorage.removeItem(PENDING_KEY);
            return null;
        }
        return entry.payload;
    } catch {
        localStorage.removeItem(PENDING_KEY);
        return null;
    }
}

function clearPending() {
    try {
        localStorage.removeItem(PENDING_KEY);
    } catch {
        /* localStorage puede estar bloqueado */
    }
}

function showOnly(card) {
    [els.loadingCard, els.gateCard, els.wizardCard, els.successCard, els.confirmCard, els.closedCard]
        .forEach(el => {
            if (el) el.hidden = el !== card;
        });
}

function setBusy(button, busy, text) {
    if (!button) return;
    if (busy) {
        button.dataset.text = button.textContent;
        button.textContent = text;
        button.disabled = true;
    } else {
        button.textContent = button.dataset.text || text;
        button.disabled = false;
    }
}

/* -------------------------------------------------------------------------- */
/* Invitación                                                                  */
/* -------------------------------------------------------------------------- */

async function submitInvite(code) {
    const normalized = normalizeText(code).toUpperCase();
    if (!normalized) {
        showStatus(els.gateStatus, "Escribe el código de invitación.");
        return;
    }

    setBusy(document.getElementById("inviteSubmit"), true, "Verificando…");
    clearStatus(els.gateStatus);

    try {
        const result = await validateInvite(normalized);
        if (!result.valida) {
            showStatus(els.gateStatus, inviteErrorMessage(result.motivo));
            return;
        }
        state.inviteCode = normalized;
        state.invite = result.invitacion;
        applyInvite(result.invitacion);
        state.step = 1;
        saveDraft();
        renderStep();
        showOnly(els.wizardCard);
    } catch (error) {
        showStatus(els.gateStatus, error.message || "No se pudo verificar el código.");
    } finally {
        setBusy(document.getElementById("inviteSubmit"), false, "Verificar código");
    }
}

function applyInvite(invitacion) {
    const f = state.form;
    f.firstName = invitacion.nombre || f.firstName;
    f.surname = invitacion.apellidos || f.surname;
    f.email = invitacion.email || f.email;
    f.emailConfirm = f.email;
    f.phone = invitacion.telefono || f.phone;
    f.dob = invitacion.fecha_nacimiento || f.dob;
    f.isla = invitacion.isla || f.isla;
    f.municipio = invitacion.municipio || f.municipio;
    f.empadronamiento = f.municipio;
    f.hasCertificate = Boolean(invitacion.tiene_certificado);

    const agrupaciones = Array.isArray(invitacion.agrupaciones) ? invitacion.agrupaciones : [];
    if (agrupaciones.length > 0) {
        f.agrupaciones = agrupaciones.map(item => ({
            agrupacionId: String(item.agrupacion_id || ""),
            seccionId: String(item.seccion_id || "")
        }));
    }
}

/* -------------------------------------------------------------------------- */
/* Render de pasos                                                             */
/* -------------------------------------------------------------------------- */

function input({ field, label, type = "text", required = false, autocomplete = "", placeholder = "", value = "", extra = "" }) {
    return `
        <div class="form-group">
            <label for="${field}">${escapeHtml(label)}${required ? ' <span class="required">*</span>' : ""}</label>
            <input type="${type}" id="${field}" data-field="${field}" value="${escapeHtml(value)}"
                ${required ? "required" : ""} ${autocomplete ? `autocomplete="${autocomplete}"` : ""}
                ${placeholder ? `placeholder="${escapeHtml(placeholder)}"` : ""} ${extra}>
        </div>`;
}

function select({ field, label, options, required = false, value = "", extra = "" }) {
    const opts = options.map(option => {
        const optionValue = typeof option === "string" ? option : option.value;
        const optionLabel = typeof option === "string" ? option : option.label;
        return `<option value="${escapeHtml(optionValue)}" ${String(optionValue) === String(value) ? "selected" : ""}>${escapeHtml(optionLabel)}</option>`;
    }).join("");
    return `
        <div class="form-group">
            <label for="${field}">${escapeHtml(label)}${required ? ' <span class="required">*</span>' : ""}</label>
            <select id="${field}" data-field="${field}" ${required ? "required" : ""} ${extra}>
                ${opts}
            </select>
        </div>`;
}

function step1() {
    const f = state.form;
    return `
        <fieldset>
            <legend>Datos personales</legend>
            ${input({ field: "firstName", label: "Nombre", required: true, autocomplete: "given-name", value: f.firstName })}
            ${input({ field: "surname", label: "Apellidos", required: true, autocomplete: "family-name", value: f.surname })}
            ${input({ field: "dni", label: "DNI / NIE", required: true, autocomplete: "off", placeholder: "12345678Z", value: f.dni })}
            ${input({ field: "dob", label: "Fecha de nacimiento", type: "date", required: true, autocomplete: "bday", value: f.dob })}
        </fieldset>`;
}

function step2() {
    const f = state.form;
    return `
        <fieldset>
            <legend>Contacto y residencia</legend>
            ${input({ field: "phone", label: "Teléfono móvil", type: "tel", required: true, autocomplete: "tel", placeholder: "612 345 678", value: f.phone })}
            ${input({ field: "email", label: "Correo electrónico", type: "email", required: true, autocomplete: "email", value: f.email })}
            ${select({
                field: "isla",
                label: "Isla",
                required: true,
                value: f.isla,
                options: [{ value: "", label: "Selecciona una isla" }, ...ISLAS_CANARIAS]
            })}
            ${input({ field: "municipio", label: "Municipio", required: true, autocomplete: "address-level2", value: f.municipio })}
            ${input({ field: "empadronamiento", label: "Municipio de empadronamiento", autocomplete: "address-level2", value: f.empadronamiento, placeholder: "Si es distinto al de residencia" })}
            <div class="form-group checkbox-group">
                <label class="checkbox-label">
                    <input type="checkbox" data-field="hasCertificate" ${f.hasCertificate ? "checked" : ""}>
                    <span>Dispongo de certificado de discapacidad o de situación que requiera adaptación</span>
                </label>
            </div>
            ${f.hasCertificate ? input({ field: "certificateType", label: "Tipo de certificado / adaptación", value: f.certificateType }) : ""}
        </fieldset>`;
}

function agrupacionRow(row, index) {
    const agrupacion = findAgrupacion(state.catalogos, row.agrupacionId);
    const secciones = agrupacion ? agrupacion.secciones : [];
    return `
        <fieldset class="agrupacion-row">
            <legend>Agrupación ${index + 1}${index === 0 ? " (obligatoria)" : ""}</legend>
            ${select({
                field: `agrupacion-${index}`,
                label: "Agrupación",
                required: index === 0,
                value: row.agrupacionId,
                options: [
                    { value: "", label: "Selecciona una agrupación" },
                    ...state.catalogos.map(a => ({ value: a.id, label: a.nombre }))
                ],
                extra: `data-agrupacion-index="${index}"`
            })}
            ${select({
                field: `seccion-${index}`,
                label: agrupacion ? "Instrumento / cuerda" : "Selecciona primero una agrupación",
                required: index === 0,
                value: row.seccionId,
                options: [
                    { value: "", label: agrupacion ? "Selecciona una sección" : "—" },
                    ...secciones.map(s => ({ value: s.id, label: s.nombre }))
                ],
                extra: `data-seccion-index="${index}" ${agrupacion ? "" : "disabled"}`
            })}
            ${index > 0 ? `<button type="button" class="btn btn-link" data-action="remove-agrupacion" data-index="${index}">Quitar</button>` : ""}
        </fieldset>`;
}

function step3() {
    const rows = state.form.agrupaciones.map(agrupacionRow).join("");
    return `
        <fieldset>
            <legend>Perfil artístico</legend>
            <p class="help-text">
                Indica la agrupación y la sección con la que participas. Puedes añadir hasta tres.
            </p>
            ${rows}
            ${state.form.agrupaciones.length < 3
                ? `<button type="button" class="btn btn-secondary" data-action="add-agrupacion">Añadir otra agrupación</button>`
                : ""}
        </fieldset>`;
}

function step4() {
    const f = state.form;
    return `
        <fieldset>
            <legend>Estudios y ocupación</legend>
            <p class="help-text">Estos datos son opcionales y ayudan a organizar la actividad.</p>
            ${input({ field: "trabajo", label: "Trabajo o profesión", autocomplete: "organization-title", value: f.trabajo })}
            <div class="form-group">
                <label for="estudios">Estudios musicales / trayectoria</label>
                <textarea id="estudios" data-field="estudios" rows="4" placeholder="Conservatorio, agrupaciones anteriores, años de práctica…">${escapeHtml(f.estudios)}</textarea>
            </div>
        </fieldset>`;
}

function step5() {
    const f = state.form;
    const usernameHint = usernameHintText();
    return `
        <fieldset>
            <legend>Credenciales de acceso</legend>
            <div class="form-group">
                <label>Correo electrónico</label>
                <div class="readonly-row">
                    <span>${escapeHtml(f.email)}</span>
                    <button type="button" class="btn btn-link" data-action="edit-email">Cambiar</button>
                </div>
            </div>
            ${input({ field: "emailConfirm", label: "Repite el correo electrónico", type: "email", required: true, autocomplete: "email", value: f.emailConfirm })}
            <div class="form-group">
                <label for="username">Nombre de usuario <span class="required">*</span></label>
                <input type="text" id="username" data-field="username" value="${escapeHtml(f.username)}"
                    autocomplete="username" spellcheck="false" required>
                <p id="usernameHint" class="field-hint ${usernameHint.className}">${escapeHtml(usernameHint.text)}</p>
            </div>
            ${input({ field: "password", label: "Contraseña", type: "password", required: true, autocomplete: "new-password", extra: 'minlength="8"' })}
            <p class="field-hint">Mínimo 8 caracteres, con al menos una letra y un número.</p>
            ${input({ field: "passwordConfirm", label: "Repite la contraseña", type: "password", required: true, autocomplete: "new-password" })}
            <div class="form-group checkbox-group">
                <label class="checkbox-label">
                    <input type="checkbox" data-field="consent" ${f.consent ? "checked" : ""} required>
                    <span>
                        Acepto el tratamiento de mis datos personales por la
                        <strong>Asociación Orquesta y Coro de Gran Canaria (OCGC)</strong> con fines de
                        gestión interna, comunicaciones y actividades de la agrupación, conforme al RGPD.
                        <span class="required">*</span>
                    </span>
                </label>
            </div>
        </fieldset>`;
}

function usernameHintText() {
    if (state.usernameStatus === "checking") return { text: "Comprobando disponibilidad…", className: "" };
    if (state.usernameStatus === "available") return { text: "Nombre de usuario disponible.", className: "ok" };
    if (state.usernameStatus === "taken") return { text: "Ese nombre de usuario ya está en uso.", className: "error" };
    if (state.usernameStatus === "invalid") return { text: "El nombre de usuario no tiene un formato válido.", className: "error" };
    return { text: "Podrás usarlo para identificarte en el área de miembros.", className: "" };
}

function renderStep() {
    if (state.step < 1) return;

    els.stepIndicator.textContent = `Paso ${state.step} de 5`;
    els.progressBar.setAttribute("aria-valuenow", String(state.step));
    els.progressFill.style.width = `${(state.step / 5) * 100}%`;
    els.backBtn.hidden = state.step <= 1;
    els.nextBtn.textContent = state.step === 5 ? "Finalizar alta" : "Siguiente";

    const renderers = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };
    els.stepContent.innerHTML = renderers[state.step]();

    clearFieldErrors(els.stepContent);
    clearStatus(els.statusMessage);

    if (state.step === 5) {
        const username = els.stepContent.querySelector('[data-field="username"]');
        if (username) username.focus();
    } else {
        const first = els.stepContent.querySelector("input, select, textarea");
        if (first) first.focus();
    }
}

/* -------------------------------------------------------------------------- */
/* Validación                                                                  */
/* -------------------------------------------------------------------------- */

function validateStep(step) {
    const f = state.form;
    const errors = {};

    if (step === 1) {
        const firstName = validateRequired(f.firstName, "Escribe tu nombre.");
        const surname = validateRequired(f.surname, "Escribe tus apellidos.");
        const dni = validateDniNie(f.dni);
        const dob = validateBirthDate(f.dob, { minAge: 14, maxAge: 110 });
        if (!firstName.valid) errors.firstName = firstName.message;
        if (!surname.valid) errors.surname = surname.message;
        if (!dni.valid) errors.dni = dni.message;
        if (!dob.valid) errors.dob = dob.message;
    }

    if (step === 2) {
        const phone = validatePhone(f.phone);
        const email = validateEmail(f.email);
        const isla = validateIsla(f.isla);
        const municipio = validateRequired(f.municipio, "Escribe tu municipio.");
        if (!phone.valid) errors.phone = phone.message;
        if (!email.valid) errors.email = email.message;
        if (!isla.valid) errors.isla = isla.message;
        if (!municipio.valid) errors.municipio = municipio.message;
        if (f.hasCertificate && !normalizeText(f.certificateType)) {
            errors.certificateType = "Indica el tipo de certificado o adaptación.";
        }
    }

    if (step === 3) {
        const seen = new Set();
        f.agrupaciones.forEach((row, index) => {
            if (!row.agrupacionId || !row.seccionId) {
                errors[`agrupacion-${index}`] = "Selecciona agrupación y sección.";
                return;
            }
            const agrupacion = findAgrupacion(state.catalogos, row.agrupacionId);
            const seccion = findSeccion(agrupacion, row.seccionId);
            if (!agrupacion || !seccion) {
                errors[`agrupacion-${index}`] = "La agrupación o la sección no son válidas.";
                return;
            }
            const key = `${row.agrupacionId}:${row.seccionId}`;
            if (seen.has(key)) {
                errors[`agrupacion-${index}`] = "No repitas la misma agrupación y sección.";
            }
            seen.add(key);
        });
    }

    if (step === 5) {
        const confirmEmail = validateConfirmEmail(f.email, f.emailConfirm);
        const username = validateUsername(f.username);
        const password = validatePassword(f.password);
        const confirmPassword = validateConfirmPassword(f.password, f.passwordConfirm);

        if (!confirmEmail.valid) errors.emailConfirm = confirmEmail.message;
        if (!username.valid) {
            errors.username = username.message;
        } else if (state.usernameStatus === "taken") {
            errors.username = "Ese nombre de usuario ya está en uso.";
        }
        if (!password.valid) errors.password = password.message;
        if (!confirmPassword.valid) errors.passwordConfirm = confirmPassword.message;
        if (!f.consent) errors.consent = "Debes aceptar el tratamiento de datos para continuar.";
    }

    return errors;
}

function paintErrors(errors) {
    clearFieldErrors(els.stepContent);
    clearStatus(els.statusMessage);

    const entries = Object.entries(errors);
    if (entries.length === 0) return;

    entries.forEach(([field, message]) => {
        if (field.startsWith("agrupacion-")) {
            const index = field.split("-")[1];
            const row = els.stepContent.querySelector(`[data-agrupacion-index="${index}"]`);
            showFieldError(row, message);
        } else if (field === "consent") {
            const checkbox = els.stepContent.querySelector('[data-field="consent"]');
            showFieldError(checkbox, message);
        } else {
            const input = els.stepContent.querySelector(`[data-field="${field}"]`);
            showFieldError(input, message);
        }
    });

    showStatus(els.statusMessage, "Revisa los campos marcados antes de continuar.");
    focusFirstInvalid(els.stepContent);
}

/* -------------------------------------------------------------------------- */
/* Eventos                                                                     */
/* -------------------------------------------------------------------------- */

els.inviteForm.addEventListener("submit", event => {
    event.preventDefault();
    submitInvite(els.inviteCode.value);
});

els.wizardForm.addEventListener("input", event => {
    const target = event.target;
    const field = target.dataset?.field;
    if (!field) return;

    if (field.startsWith("agrupacion-")) {
        const index = Number(field.split("-")[1]);
        state.form.agrupaciones[index].agrupacionId = target.value;
        state.form.agrupaciones[index].seccionId = "";
        saveDraft();
        renderStep();
        return;
    }

    if (field.startsWith("seccion-")) {
        const index = Number(field.split("-")[1]);
        state.form.agrupaciones[index].seccionId = target.value;
        saveDraft();
        return;
    }

    if (target.type === "checkbox") {
        state.form[field] = target.checked;
    } else {
        state.form[field] = target.value;
    }

    if (field === "username") {
        onUsernameChanged(target.value);
    }

    saveDraft();
});

els.wizardForm.addEventListener("change", event => {
    const target = event.target;
    const field = target.dataset?.field;

    if (field === "hasCertificate") {
        state.form.hasCertificate = target.checked;
        saveDraft();
        renderStep();
        return;
    }

    if (field && field.startsWith("agrupacion-")) {
        const index = Number(field.split("-")[1]);
        state.form.agrupaciones[index].agrupacionId = target.value;
        state.form.agrupaciones[index].seccionId = "";
        saveDraft();
        renderStep();
        return;
    }

    if (field && field.startsWith("seccion-")) {
        const index = Number(field.split("-")[1]);
        state.form.agrupaciones[index].seccionId = target.value;
        saveDraft();
    }
});

els.wizardForm.addEventListener("click", event => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;

    if (action === "add-agrupacion") {
        if (state.form.agrupaciones.length < 3) {
            state.form.agrupaciones.push({ agrupacionId: "", seccionId: "" });
            saveDraft();
            renderStep();
        }
    }

    if (action === "remove-agrupacion") {
        const index = Number(event.target.closest("[data-action]").dataset.index);
        state.form.agrupaciones.splice(index, 1);
        if (state.form.agrupaciones.length === 0) {
            state.form.agrupaciones.push({ agrupacionId: "", seccionId: "" });
        }
        saveDraft();
        renderStep();
    }

    if (action === "edit-email") {
        state.step = 2;
        renderStep();
    }
});

els.backBtn.addEventListener("click", () => {
    if (state.step > 1) {
        state.step -= 1;
        renderStep();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
});

els.wizardForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (state.step < 5) {
        const errors = validateStep(state.step);
        if (Object.keys(errors).length > 0) {
            paintErrors(errors);
            return;
        }
        state.step += 1;
        saveDraft();
        renderStep();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
    }

    const errors = validateStep(5);
    if (Object.keys(errors).length > 0) {
        paintErrors(errors);
        return;
    }

    setBusy(els.nextBtn, true, "Creando ficha…");
    clearStatus(els.statusMessage);

    try {
        if (state.usernameStatus !== "available") {
            const available = await usernameAvailable(state.form.username);
            if (!available) {
                state.usernameStatus = "taken";
                paintErrors({ username: "Ese nombre de usuario ya está en uso." });
                return;
            }
            state.usernameStatus = "available";
        }

        const payload = buildPayload();
        const result = await completeRegistration(state.inviteCode, payload, state.form.password);

        if (result.needsConfirmation) {
            if (els.confirmEmailText) els.confirmEmailText.textContent = payload.email;
            sessionStorage.removeItem(DRAFT_KEY);
            showOnly(els.confirmCard);
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }

        sessionStorage.removeItem(DRAFT_KEY);
        els.successText.textContent = `${payload.first_name}, tu alta se ha registrado correctamente.`;
        showOnly(els.successCard);
        window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
        const message = friendlyError(error);
        showStatus(els.statusMessage, message);
        window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
        setBusy(els.nextBtn, false, "Finalizar alta");
    }
});

function confirmRedirectUrl(code) {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("code", code);
    url.searchParams.set("confirm", "1");
    return url.toString();
}

/**
 * Completa el alta.
 *
 * - En local usa el RPC de desarrollo (usuario de Auth ya confirmado).
 * - En producción crea la cuenta con signUp y registra al miembro con
 *   registrar_miembro. Si Supabase exige confirmar el correo, guarda el
 *   borrador para reanudar el alta al volver desde el enlace del correo.
 */
async function completeRegistration(code, payload, password) {
    if (isLocalEnvironment) {
        await registerMemberLocal(code, payload);
        try {
            await signInMember(payload.email, password);
        } catch {
            /* El alta ya está hecha; el acceso se puede probar manualmente. */
        }
        return {};
    }

    let session = await getMemberSession();
    if (session && (session.user?.email || "").toLowerCase() !== payload.email) {
        await supabaseAuth.auth.signOut();
        session = null;
    }

    if (!session) {
        const result = await signUpMember({
            email: payload.email,
            password,
            code,
            redirectTo: confirmRedirectUrl(code)
        });

        if (result.hasSession) {
            session = await getMemberSession();
        } else if (result.alreadyRegistered) {
            session = await signInMember(payload.email, password);
        } else {
            savePending(code, payload);
            return { needsConfirmation: true };
        }
    }

    await registerMember(code, payload);
    clearPending();
    return {};
}

/**
 * Reanuda el alta cuando se vuelve desde el enlace de confirmación del correo.
 */
async function resumeRegistration(code) {
    showOnly(els.loadingCard);

    const session = await getMemberSession();
    if (!session) {
        els.inviteCode.value = code;
        showOnly(els.gateCard);
        showStatus(
            els.gateStatus,
            "Tu enlace ha caducado o ya se usó en otro navegador. Introduce el código de nuevo para completar el alta."
        );
        return;
    }

    const pending = readPending(code);
    if (!pending) {
        // Hay sesión pero no borrador local: se repite el asistente con el
        // código precargado y se registra al miembro directamente.
        await submitInvite(code);
        return;
    }

    try {
        await registerMember(code, pending);
        clearPending();
        els.successText.textContent = `${pending.first_name}, tu alta se ha registrado correctamente.`;
        showOnly(els.successCard);
        window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
        els.inviteCode.value = code;
        showOnly(els.gateCard);
        showStatus(els.gateStatus, friendlyError(error));
    }
}

function buildPayload() {
    const f = state.form;
    return {
        first_name: normalizeText(f.firstName),
        surname: normalizeText(f.surname),
        dni: normalizeDni(f.dni),
        birth_date: f.dob,
        phone: normalizePhone(f.phone),
        email: String(f.email).trim().toLowerCase(),
        isla: normalizeText(f.isla),
        municipio: normalizeText(f.municipio),
        empadronamiento: normalizeText(f.empadronamiento) || normalizeText(f.municipio),
        has_certificate: Boolean(f.hasCertificate),
        certificate_type: f.hasCertificate ? normalizeText(f.certificateType) : "",
        trabajo: normalizeText(f.trabajo),
        estudios: normalizeText(f.estudios),
        username: String(f.username).trim().toLowerCase(),
        password: f.password,
        consent: true,
        agrupaciones: f.agrupaciones.map(row => ({
            agrupacion_id: row.agrupacionId,
            seccion_id: row.seccionId
        }))
    };
}

function friendlyError(error) {
    const message = String(error?.message || "");
    if (message.includes("dev_registrar_miembro") || message.includes("Could not find the function")) {
        return "El alta local no está disponible en este entorno. Contacta con la administración.";
    }
    if (message.includes("correo de la sesión")) {
        return "La sesión abierta no coincide con este alta. Cierra sesión y vuelve a intentarlo.";
    }
    if (message.includes("ya tiene una ficha")) {
        return "Esta cuenta ya tiene una ficha de miembro. Puedes acceder al área de miembros.";
    }
    if (message.includes("duplicate key") || message.includes("ya está")) {
        return message;
    }
    return message || "No se pudo completar el alta. Inténtalo de nuevo.";
}

function onUsernameChanged(value) {
    clearTimeout(state.usernameTimer);
    const validation = validateUsername(value);
    if (!validation.valid) {
        state.usernameStatus = value ? "invalid" : null;
        updateUsernameHint();
        return;
    }

    state.usernameStatus = "checking";
    updateUsernameHint();

    state.usernameTimer = setTimeout(async () => {
        try {
            const available = await usernameAvailable(validation.value);
            state.usernameStatus = available ? "available" : "taken";
        } catch {
            state.usernameStatus = null;
        }
        updateUsernameHint();
    }, 450);
}

function updateUsernameHint() {
    const hint = document.getElementById("usernameHint");
    if (!hint) return;
    const info = usernameHintText();
    hint.textContent = info.text;
    hint.className = `field-hint ${info.className}`;
}

/* -------------------------------------------------------------------------- */
/* Arranque                                                                    */
/* -------------------------------------------------------------------------- */

async function init() {
    showOnly(els.loadingCard);
    loadDraft();

    // El alta se puede cerrar desde el panel de administración.
    try {
        const settings = await getFormSettings("registro");
        if (settings.published === false) {
            if (els.closedMessage) {
                els.closedMessage.textContent = settings.closed_message
                    || "El plazo de alta de miembros está cerrado.";
            }
            showOnly(els.closedCard);
            return;
        }
    } catch {
        if (els.closedMessage) {
            els.closedMessage.textContent =
                "No se pudo comprobar el estado del alta. Inténtalo de nuevo en unos minutos.";
        }
        showOnly(els.closedCard);
        return;
    }

    try {
        state.catalogos = await loadCatalogos();
    } catch {
        state.catalogos = [];
    }

    const params = new URLSearchParams(window.location.search);
    const code = (params.get("code") || params.get("t") || "").trim();
    const isConfirmation = params.get("confirm") === "1";

    if (code) {
        els.inviteCode.value = code.trim().toUpperCase();
        state.inviteCode = code.trim().toUpperCase();

        if (isConfirmation && !isLocalEnvironment) {
            await resumeRegistration(state.inviteCode);
            return;
        }

        await submitInvite(code);
        return;
    }

    if (state.inviteCode) {
        els.inviteCode.value = state.inviteCode;
    }
    showOnly(els.gateCard);
    els.inviteCode.focus();
}

init();
