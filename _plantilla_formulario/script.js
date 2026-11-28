import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { supabaseConfig } from "../assets/supabase-config.js";
import { verifyBeforeSubmit } from "../assets/form-gate.js?v=3";

// Conexión Supabase (conmuta automáticamente entre Desarrollo y Producción)
const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey);

// =============================================================================
// CONFIGURACIÓN: Ajusta estos dos valores para tu nuevo formulario
// =============================================================================
const FORM_SLUG = "slug_del_formulario"; // Debe coincidir con assets/forms-registry.js
const TABLE_NAME = "nombre_de_la_tabla"; // Nombre de la tabla en Supabase
// =============================================================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("templateForm");
    const submitBtn = document.getElementById("submitBtn");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        // 1. Verificar con el Gatekeeper que el formulario sigue abierto antes de enviar
        const isOpen = await verifyBeforeSubmit(FORM_SLUG);
        if (!isOpen) return;

        const originalBtnText = submitBtn.innerText;
        submitBtn.disabled = true;
        submitBtn.innerText = "Enviando respuesta…";

        const formData = new FormData(form);
        const raw = Object.fromEntries(formData.entries());

        // 2. Mapear datos a enviar a Supabase
        const payload = {
            full_name: raw.fullName?.trim() || "",
            email: raw.email?.trim() || "",
            phone: raw.phone?.trim() || "",
            custom_option: raw.customOption || "",
            comments: raw.comments?.trim() || null,
            data_protection_accepted: Boolean(raw.dataProtection)
        };

        try {
            const { error } = await supabase.from(TABLE_NAME).insert(payload);

            if (error) {
                console.error("[Formulario] Error al guardar en Supabase:", error);
                alert("Hubo un error al registrar tu respuesta. Por favor, inténtalo de nuevo.");
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
                return;
            }

            // Redirección a la página de agradecimiento propia de la carpeta
            window.location.href = "thank-you.html";
        } catch (err) {
            console.error("[Formulario] Error de conexión:", err);
            alert("No se pudo conectar con el servidor. Revisa tu conexión a internet.");
            submitBtn.disabled = false;
            submitBtn.innerText = originalBtnText;
        }
    });
});
