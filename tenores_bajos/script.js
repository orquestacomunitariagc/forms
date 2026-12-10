import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { supabaseConfig } from "../assets/supabase-config.js";
import { verifyBeforeSubmit, commitActiveTokenUsage } from "../assets/form-gate.js?v=4";
import { REHEARSAL_SCHEDULE } from "./rehearsals.js?v=2";

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------

const SLUG = "tenores_bajos";
const TABLE = "respuestas_tenores_bajos";
const MIN_PHONE_DIGITS = 9;

// El formulario público debe enviar siempre como rol "anon", aunque en este
// navegador se haya iniciado sesión en el panel de administración (mismo
// origen, misma sesión guardada en localStorage).
const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    }
});

function countDigits(value) {
    return (value.match(/\d/g) || []).length;
}

function radioValue(form, name) {
    const checked = form.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "";
}

// ---------------------------------------------------------------------------
// Formulario
// ---------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("registrationForm");
    if (!form) return;

    const scheduleList = document.getElementById("scheduleList");
    const commitmentInputs = [...form.querySelectorAll('input[name="attendanceCommitment"]')];
    const justificationGroup = document.getElementById("justificationGroup");
    const justificationInput = document.getElementById("justification");
    const phoneInput = document.getElementById("phone");
    const emailInput = document.getElementById("email");
    const commentsInput = document.getElementById("comments");
    const dataProtection = document.getElementById("dataProtection");
    const submitBtn = document.getElementById("submitBtn");
    const formError = document.getElementById("formError");

    // -----------------------------------------------------------------------
    // Horario de ensayos (rehearsals.js)
    // -----------------------------------------------------------------------

    function renderSchedule() {
        const items = (Array.isArray(REHEARSAL_SCHEDULE) ? REHEARSAL_SCHEDULE : [])
            .filter((item) => item && item.day);

        scheduleList.replaceChildren(
            ...items.map((item) => {
                const li = document.createElement("li");
                const day = document.createElement("strong");
                day.textContent = item.day;
                li.append(day);

                if (item.time) {
                    li.append(document.createTextNode(`: ${item.time}`));
                }
                return li;
            })
        );
    }

    renderSchedule();

    // -----------------------------------------------------------------------
    // Compromiso de asistencia
    // -----------------------------------------------------------------------

    function selectedCommitment() {
        return radioValue(form, "attendanceCommitment");
    }

    /**
     * La justificación solo se muestra (y solo es obligatoria) cuando la
     * persona responde que no puede comprometerse a asistir con regularidad.
     */
    function syncJustification() {
        const needsJustification = selectedCommitment() === "no";

        justificationGroup.classList.toggle("hidden", !needsJustification);
        justificationInput.required = needsJustification;

        if (!needsJustification) {
            justificationInput.setCustomValidity("");
        }
    }

    commitmentInputs.forEach((input) => input.addEventListener("change", syncJustification));
    syncJustification();

    function validateJustification() {
        justificationInput.setCustomValidity("");

        if (!justificationInput.required) return;

        if (!justificationInput.value.trim()) {
            justificationInput.setCustomValidity(
                "Cuéntanos brevemente por qué no puedes comprometerte a asistir con regularidad."
            );
        }
    }

    justificationInput.addEventListener("input", () => justificationInput.setCustomValidity(""));
    justificationInput.addEventListener("blur", validateJustification);

    // -----------------------------------------------------------------------
    // Teléfono
    // -----------------------------------------------------------------------

    function validatePhone() {
        phoneInput.setCustomValidity("");

        const value = phoneInput.value.trim();
        if (!value) {
            phoneInput.setCustomValidity("Introduce un teléfono de contacto.");
            return;
        }
        if (countDigits(value) < MIN_PHONE_DIGITS) {
            phoneInput.setCustomValidity(
                `Introduce un teléfono válido (al menos ${MIN_PHONE_DIGITS} dígitos).`
            );
        }
    }

    phoneInput.addEventListener("input", () => phoneInput.setCustomValidity(""));
    phoneInput.addEventListener("blur", validatePhone);

    // -----------------------------------------------------------------------
    // Mensajes y estado del botón
    // -----------------------------------------------------------------------

    function showError(message) {
        formError.textContent = message;
        formError.classList.remove("hidden");
        formError.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function hideError() {
        formError.textContent = "";
        formError.classList.add("hidden");
    }

    function setSubmitting(isSubmitting) {
        submitBtn.disabled = isSubmitting;
        submitBtn.textContent = isSubmitting ? "Enviando…" : "Enviar inscripción";
    }

    // -----------------------------------------------------------------------
    // Envío
    // -----------------------------------------------------------------------

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        hideError();

        validatePhone();
        validateJustification();

        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        const commitment = selectedCommitment();
        if (commitment !== "si" && commitment !== "no") {
            showError("Indica si puedes comprometerte a asistir regularmente a los ensayos.");
            return;
        }

        const committed = commitment === "si";

        const payload = {
            full_name: document.getElementById("fullName").value.trim(),
            email: emailInput.value.trim().toLowerCase(),
            phone: phoneInput.value.trim(),
            voice_type: radioValue(form, "voiceType"),
            previous_choir_experience: radioValue(form, "choirExperience") === "si",
            attendance_commitment: committed,
            attendance_justification: committed ? null : justificationInput.value.trim(),
            comments: commentsInput.value.trim() || null,
            data_protection_accepted: dataProtection.checked
        };

        const isOpen = await verifyBeforeSubmit(SLUG);
        if (!isOpen) {
            return;
        }

        setSubmitting(true);

        try {
            const { error } = await supabase.from(TABLE).insert(payload);

            if (error) {
                console.error("Error al guardar la respuesta:", {
                    status: error.status,
                    code: error.code,
                    message: error.message,
                    details: error.details,
                    hint: error.hint
                });
                showError(
                    "No hemos podido registrar tu respuesta. Inténtalo de nuevo en unos minutos. " +
                    "Si el problema continúa, escríbenos indicando el error" +
                    (error.code ? ` (código ${error.code})` : "") + "."
                );
                setSubmitting(false);
                return;
            }

            // Solo tiene efecto si el formulario se abrió con un token de grupo
            // o nominal; en acceso público no hace nada.
            await commitActiveTokenUsage();

            window.location.href = "thank-you.html";
        } catch (error) {
            console.error("Error de conexión al guardar la respuesta:", error);
            showError(
                "No hemos podido conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo."
            );
            setSubmitting(false);
        }
    });
});
