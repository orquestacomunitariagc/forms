import { isFormPublished } from "./forms-registry.js";

/**
 * Gatekeeper universal para formularios.
 * Verifica si el formulario está publicado. Si no lo está:
 *  1. Oculta el formulario y los botones de acción.
 *  2. Renderiza una pantalla de "Convocatoria cerrada" corporativa y elegante.
 *  3. Inhabilita cualquier intento de envío de datos.
 *
 * @param {string} slug - Identificador del formulario ('asistencia', 'ensayos_tarde', 'coro_infantil')
 * @param {object} options - Opciones opcionales:
 *    - formSelector: selector del formulario (por defecto 'form')
 *    - containerSelector: selector del contenedor principal (por defecto '.container')
 *    - backHref: enlace de vuelta a la portada (por defecto 'index.html' o '../index.html')
 */
export async function initFormGate(slug, options = {}) {
    const formSelector = options.formSelector || 'form';
    const containerSelector = options.containerSelector || '.container';
    // Detectar si estamos en una subcarpeta (cualquiera: asistencia/, ensayos_tarde/, coro_infantil/, etc.)
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const isInSubfolder = pathParts.length > 1;
    const backHref = options.backHref || (isInSubfolder ? '../index.html' : 'index.html');

    try {
        const { published, closed_message } = await isFormPublished(slug);

        if (!published) {
            applyClosedGateUI({
                slug,
                closed_message,
                formSelector,
                containerSelector,
                backHref
            });
            return false;
        }

        return true;
    } catch (err) {
        console.warn(`[form-gate] No se pudo verificar el estado de '${slug}':`, err);
        return true;
    }
}

/**
 * Verifica en el momento del submit que el formulario siga abierto.
 * Devuelve true si está abierto, false si fue cerrado y alerta al usuario.
 */
export async function verifyBeforeSubmit(slug) {
    try {
        const { published, closed_message } = await isFormPublished(slug);
        if (!published) {
            alert(closed_message || 'El plazo de este formulario ha concluido. No se ha enviado su respuesta.');
            window.location.reload();
            return false;
        }
        return true;
    } catch (err) {
        return true;
    }
}

function applyClosedGateUI({ closed_message, formSelector, containerSelector, backHref }) {
    // 1. Ocultar o deshabilitar todos los formularios de la página
    const forms = document.querySelectorAll(formSelector);
    forms.forEach(f => {
        f.style.display = 'none';
        const elements = f.elements;
        for (let i = 0; i < elements.length; i++) {
            elements[i].disabled = true;
        }
    });

    // 2. Ocultar botones de descarga o planificaciones asociadas
    const planBtn = document.getElementById('planification-btn-container');
    if (planBtn) planBtn.style.display = 'none';

    // 3. Crear bloque de aviso de cierre
    const notice = document.createElement('div');
    notice.className = 'form-closed-card';
    notice.innerHTML = `
        <div style="text-align: center; padding: 40px 20px; background: #fff; border-radius: 12px; border: 1px solid #e1e8ed; margin-top: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="font-size: 52px; line-height: 1; margin-bottom: 16px;">🔒</div>
            <h3 style="color: #2c3e50; font-size: 1.5rem; margin-bottom: 12px; font-weight: 700;">Convocatoria / Formulario Cerrado</h3>
            <p style="color: #555; font-size: 1.05rem; max-width: 480px; margin: 0 auto 24px; line-height: 1.6;">
                ${closed_message || 'El plazo para completar este formulario no está disponible en este momento o ha finalizado.'}
            </p>
            <div style="display: flex; justify-content: center; gap: 12px; flex-wrap: wrap;">
                <a href="${backHref}" style="display: inline-block; background-color: #2c3e50; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 0.95rem; transition: background 0.2s ease;">
                    ← Volver a la portada de convocatorias
                </a>
            </div>
        </div>
    `;

    // 4. Insertar en el contenedor
    const container = document.querySelector(containerSelector) || document.body;
    container.appendChild(notice);
}
