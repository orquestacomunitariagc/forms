import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { supabaseConfig } from "../assets/supabase-config.js";
import { verifyBeforeSubmit, commitActiveTokenUsage, getActiveFormToken } from "../assets/form-gate.js?v=2";

const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey);
const TABLE_NAME = "miembros_ocgc";

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('registroForm');
    const submitBtn = document.getElementById('submitBtn');

    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const formData = new FormData(form);
        const raw = Object.fromEntries(formData.entries());

        const originalBtnText = submitBtn.innerText;
        submitBtn.disabled = true;
        submitBtn.innerText = 'Registrando en la OCGC...';

        try {
            // 1. Validar que la convocatoria y el token sigan vigentes
            const isOpen = await verifyBeforeSubmit('registro');
            if (!isOpen) {
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
                return;
            }

            // 2. Extraer el token activo utilizado
            const activeToken = getActiveFormToken();

            // 3. Preparar el payload de alta
            const payload = {
                full_name: (raw.fullName || '').trim(),
                dni: (raw.dni || '').trim().toUpperCase(),
                email: (raw.email || '').trim().toLowerCase(),
                phone: (raw.phone || '').trim(),
                agrupacion: raw.agrupacion || 'Orquesta',
                instrumento_cuerda: raw.instrument || '',
                birth_date: raw.birthDate || null,
                address: (raw.address || '').trim() || null,
                city: (raw.city || '').trim() || null,
                postal_code: (raw.postalCode || '').trim() || null,
                notes: (raw.notes || '').trim() || null,
                registered_via_token: activeToken || null
            };

            // 4. Insertar en la tabla miembros_ocgc
            const { error } = await supabase.from(TABLE_NAME).insert(payload);
            if (error) throw error;

            // 5. Quemar el token nominal para que no pueda reutilizarse
            await commitActiveTokenUsage();

            // 6. Redirigir a confirmación
            window.location.href = 'thank-you.html';
        } catch (error) {
            console.error("Error al registrar miembro:", error);
            const msg = error?.message || 'Hubo un error al procesar tu alta.';
            alert("No se pudo completar el registro: " + msg);
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerText = originalBtnText;
        }
    });
});
