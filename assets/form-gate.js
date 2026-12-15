import {
    getFormSettings,
    validateFormToken,
    recordTokenUsage,
    checkDatabaseAvailability,
    hasSeparateLocalServer
} from "./forms-registry.js?v=5";
import { getFormScheduleState, formatScheduleDateTime } from "./lib/schedule.js";

/**
 * Gatekeeper universal para formularios OCGC.
 * Verifica:
 *  1. Si el formulario está publicado. Si no lo está, bloquea con pantalla de cierre.
 *  2. Si el formulario requiere token (access_type === 'token') o si se proporciona un token:
 *     - Valida el token contra la base de datos (grupo o nominal).
 *     - Bloquea si no existe, si está inactivo, o si es nominal y ya fue usado.
 *     - Si es nominal y contiene recipient_name, autocompleta y bloquea el campo de nombre.
 *
 * @param {string} slug - Identificador del formulario ('asistencia', 'ensayos_tarde', 'coro_infantil', 'registro')
 * @param {object} options - Opciones opcionales:
 *    - formSelector: selector del formulario (por defecto 'form')
 *    - containerSelector: selector del contenedor principal (por defecto '.container')
 *    - backHref: enlace de vuelta a la portada (por defecto 'index.html' o '../index.html')
 *    - nameFieldSelector: selector para autocompletar el nombre nominal (por defecto '#fullName, [name="fullName"], [name="full_name"]')
 */
export async function initFormGate(slug, options = {}) {
    const formSelector = options.formSelector || 'form';
    const containerSelector = options.containerSelector || '.container';
    const nameFieldSelector = options.nameFieldSelector || '#fullName, [name="fullName"], [name="full_name"]';
    const thankYouUrl = options.thankYouUrl || 'thank-you.html';
    const backHref = options.backHref || null;

    // 1. Leer token de la URL si existe (?t=... o ?token=...)
    const urlParams = new URLSearchParams(window.location.search);
    const tokenParam = (urlParams.get('t') || urlParams.get('token') || '').trim();

    // Si el usuario vuelve atrás (bfcache o historial) tras enviar, redirigir a confirmación
    // para evitar reenvíos duplicados.
    const submissionKey = getSubmissionStorageKey(slug, tokenParam);
    const redirectIfBackAfterSubmit = (event) => {
        try {
            if (!sessionStorage.getItem(submissionKey)) return;
            const navEntry = performance.getEntriesByType?.('navigation')?.[0];
            const isBackForward = Boolean(event?.persisted) || navEntry?.type === 'back_forward';
            if (isBackForward) {
                window.location.replace(thankYouUrl);
            }
        } catch {
            // Ignorar si sessionStorage no está disponible.
        }
    };
    window.addEventListener('pageshow', redirectIfBackAfterSubmit);

    // Ocultar el formulario mientras se verifica el estado y el token (evita FOUC)
    const forms = [...document.querySelectorAll(formSelector)];
    forms.forEach(f => { f.style.display = 'none'; });

    const container = document.querySelector(containerSelector) || document.body;
    const loadingNotice = document.createElement('div');
    loadingNotice.className = 'form-gate-loading';
    loadingNotice.innerHTML = `
        <div style="text-align: center; padding: 32px 20px; color: #64748b; font-size: 0.95rem;">
            Comprobando disponibilidad del formulario…
        </div>
    `;
    container.appendChild(loadingNotice);

    try {
        const settings = await getFormSettings(slug);
        const schedule = getFormScheduleState(settings);

        // A. Verificar publicación general y ventana horaria
        if (!schedule.open) {
            loadingNotice.remove();
            const scheduledMessage = schedule.status === 'scheduled' && settings.open_at
                ? `Este formulario abrirá el ${formatScheduleDateTime(settings.open_at)} (hora de Canarias).`
                : settings.closed_message;

            applyClosedGateUI({
                title: schedule.status === 'scheduled' ? 'Convocatoria Programada' : undefined,
                icon: schedule.status === 'scheduled' ? '🕒' : undefined,
                closed_message: scheduledMessage,
                formSelector,
                containerSelector,
                backHref
            });
            return false;
        }

        // A2. Si el formulario apunta al servidor propio ('local'), verificar que esté disponible
        if (settings.db_target === 'local' && hasSeparateLocalServer()) {
            const dbStatus = await checkDatabaseAvailability('local', { force: true });
            if (!dbStatus.available) {
                loadingNotice.remove();
                applyClosedGateUI({
                    title: 'Servicio Temporalmente No Disponible',
                    icon: '⚠️',
                    closed_message: 'El servidor donde se registran las respuestas de este formulario no está disponible en este momento. Por favor, inténtalo de nuevo más tarde.',
                    formSelector,
                    containerSelector,
                    backHref
                });
                return false;
            }
        }

        // B. Verificar control de acceso por Token (estricto para cualquier modo no público)
        const isPublic = !settings.access_type || settings.access_type === 'public';

        if (!isPublic && !tokenParam) {
            loadingNotice.remove();
            const isGroup = settings.access_type === 'group';
            applyTokenGateUI({
                title: 'Acceso Restringido',
                icon: '🔒',
                message: isGroup
                    ? 'Este formulario está reservado para los miembros de la OCGC y requiere el enlace de acceso oficial proporcionado en el grupo de WhatsApp.'
                    : 'Este formulario es de acceso exclusivo y requiere una invitación nominal individual con token emitida por la administración de la OCGC.',
                formSelector,
                containerSelector,
                backHref
            });
            return false;
        }

        if (tokenParam) {
            const tokenResult = await validateFormToken(slug, tokenParam);

            if (!tokenResult.valid) {
                loadingNotice.remove();
                let title = 'Enlace No Válido';
                let icon = '❌';
                let message = 'El enlace de acceso utilizado no es válido o no existe en el sistema.';

                if (tokenResult.reason === 'inactive') {
                    title = 'Enlace Desactivado';
                    icon = '🔒';
                    message = 'Este enlace de acceso ha sido desactivado temporal o definitivamente por la administración de la OCGC.';
                } else if (tokenResult.reason === 'already_used') {
                    title = 'Invitación Ya Completada';
                    icon = '✓';
                    message = 'Esta invitación nominal ya fue enviada y registrada previamente en nuestra base de datos. Cada invitación es de un solo uso.';
                } else if (tokenResult.reason === 'not_opened_yet') {
                    title = 'Convocatoria Programada';
                    icon = '🕒';
                    message = settings.open_at
                        ? `Este formulario abrirá el ${formatScheduleDateTime(settings.open_at)} (hora de Canarias).`
                        : 'Este formulario todavía no está abierto.';
                } else if (tokenResult.reason === 'closed') {
                    title = 'Convocatoria / Formulario Cerrado';
                    icon = '🔒';
                    message = settings.closed_message || 'El plazo de este formulario ha finalizado.';
                }

                applyTokenGateUI({
                    title,
                    icon,
                    message,
                    formSelector,
                    containerSelector,
                    backHref
                });
                return false;
            }

            // Validar coherencia entre el tipo de token y el modo de acceso configurado
            if (settings.access_type === 'token' && tokenResult.data.token_type !== 'nominal') {
                loadingNotice.remove();
                applyTokenGateUI({
                    title: 'Invitación Nominal Requerida',
                    icon: '👤',
                    message: 'Este formulario requiere una invitación nominal individual. No se permite el acceso mediante enlaces grupales.',
                    formSelector,
                    containerSelector,
                    backHref
                });
                return false;
            }

            if (settings.access_type === 'group' && tokenResult.data.token_type !== 'group') {
                loadingNotice.remove();
                applyTokenGateUI({
                    title: 'Enlace de Grupo Requerido',
                    icon: '👥',
                    message: 'Este formulario requiere el enlace oficial del grupo de WhatsApp.',
                    formSelector,
                    containerSelector,
                    backHref
                });
                return false;
            }

            // Token válido: guardar en memoria global de la sesión
            window.__OCGC_ACTIVE_TOKEN__ = {
                slug,
                token: tokenParam,
                data: tokenResult.data
            };

            // Si es un token nominal con nombre fijado, autocompletar y bloquear
            if (tokenResult.data.token_type === 'nominal' && tokenResult.data.recipient_name) {
                applyNominalRecipient(nameFieldSelector, tokenResult.data.recipient_name);
            }
        }

        loadingNotice.remove();
        forms.forEach(f => { f.style.display = ''; });
        return true;
    } catch (err) {
        loadingNotice.remove();
        console.warn(`[form-gate] Advertencia al verificar '${slug}':`, err);
        // Si falla la verificación y no es público, denegar acceso por seguridad
        applyTokenGateUI({
            title: 'Verificación No Disponible',
            icon: '⚠️',
            message: 'No se pudo verificar la validez del enlace de acceso. Por favor, comprueba tu conexión a internet o contacta con administración.',
            formSelector,
            containerSelector,
            backHref
        });
        return false;
    }
}

/**
 * Autocompleta el nombre del destinatario nominal y lo marca como solo lectura.
 */
function applyNominalRecipient(selector, name) {
    const field = document.querySelector(selector);
    if (!field) return;

    field.value = name;
    field.readOnly = true;
    field.style.backgroundColor = '#f4f6f8';
    field.style.cursor = 'not-allowed';

    // Evitar que se duplique el aviso si ya existe
    if (!field.parentNode.querySelector('.nominal-badge')) {
        const badge = document.createElement('div');
        badge.className = 'nominal-badge';
        badge.style.cssText = 'margin-top: 6px; font-size: 0.82rem; color: #2e7d32; display: flex; align-items: center; gap: 4px; font-weight: 500;';
        badge.innerHTML = `<span>🔒</span> <span>Nombre asignado por invitación nominal (no modificable).</span>`;
        field.parentNode.appendChild(badge);
    }
}

/**
 * Devuelve el token activo en la página actual (si existe).
 */
export function getActiveFormToken() {
    return window.__OCGC_ACTIVE_TOKEN__ ? window.__OCGC_ACTIVE_TOKEN__.token : null;
}

function getSubmissionStorageKey(slug, token) {
    return `ocgc_submitted:${slug}:${token || 'public'}`;
}

/**
 * Registra el uso del token activo tras enviar el formulario con éxito.
 */
export async function commitActiveTokenUsage() {
    const active = window.__OCGC_ACTIVE_TOKEN__;
    if (!active || !active.token) return;
    try {
        await recordTokenUsage(active.slug, active.token);
    } catch (e) {
        console.warn('[form-gate] No se pudo registrar uso de token:', e);
    }
}

/**
 * Finaliza un envío exitoso: registra el uso del token, marca la sesión
 * para bloquear retrocesos (bfcache) y sustituye la entrada del historial
 * con la página de confirmación.
 */
export async function completeFormSubmission(slug, thankYouUrl = 'thank-you.html') {
    await commitActiveTokenUsage();
    const active = window.__OCGC_ACTIVE_TOKEN__;
    const token = active?.slug === slug ? active.token : '';
    try {
        sessionStorage.setItem(getSubmissionStorageKey(slug, token), String(Date.now()));
    } catch {
        // Ignorar si sessionStorage no está disponible.
    }
    window.location.replace(thankYouUrl);
}

/**
 * Verifica en el momento del submit que el formulario y el token sigan abiertos.
 * Devuelve true si está abierto, false si fue cerrado y alerta al usuario.
 */
export async function verifyBeforeSubmit(slug) {
    try {
        const settings = await getFormSettings(slug);
        const schedule = getFormScheduleState(settings);
        if (!schedule.open) {
            const msg = schedule.status === 'scheduled' && settings.open_at
                ? `Este formulario abrirá el ${formatScheduleDateTime(settings.open_at)} (hora de Canarias). No se ha enviado su respuesta.`
                : (settings.closed_message || 'El plazo de este formulario ha concluido. No se ha enviado su respuesta.');
            alert(msg);
            window.location.reload();
            return false;
        }

        if (settings.db_target === 'local' && hasSeparateLocalServer()) {
            const dbStatus = await checkDatabaseAvailability('local', { force: true });
            if (!dbStatus.available) {
                alert('El servidor donde se registran las respuestas no está disponible en este momento. No se ha enviado su respuesta. Por favor, espera unos instantes e inténtalo de nuevo.');
                return false;
            }
        }

        const isPublic = !settings.access_type || settings.access_type === 'public';
        if (!isPublic) {
            const active = window.__OCGC_ACTIVE_TOKEN__;
            const tokenStr = active ? active.token : null;
            if (!tokenStr) {
                alert('Este formulario requiere un enlace de acceso con token válido.');
                window.location.reload();
                return false;
            }

            const res = await validateFormToken(slug, tokenStr);
            if (!res.valid) {
                alert('El enlace de acceso ya no es válido o ha sido desactivado. No se ha enviado su respuesta.');
                window.location.reload();
                return false;
            }

            if (settings.access_type === 'token' && res.data.token_type !== 'nominal') {
                alert('Este formulario requiere una invitación nominal individual.');
                window.location.reload();
                return false;
            }

            if (settings.access_type === 'group' && res.data.token_type !== 'group') {
                alert('Este formulario requiere el enlace oficial del grupo de WhatsApp.');
                window.location.reload();
                return false;
            }
        }

        return true;
    } catch (err) {
        console.error('[form-gate] Error en verifyBeforeSubmit:', err);
        return false;
    }
}

function applyClosedGateUI({ title, icon, closed_message, formSelector, containerSelector, backHref }) {
    hideFormsAndActions(formSelector);

    const backAction = backHref
        ? `<div style="display: flex; justify-content: center; gap: 12px; flex-wrap: wrap;">
                <a href="${backHref}" style="display: inline-block; background-color: #2c3e50; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 0.95rem; transition: background 0.2s ease;">
                    ← Volver a la portada de convocatorias
                </a>
            </div>`
        : '';

    const notice = document.createElement('div');
    notice.className = 'form-closed-card';
    notice.innerHTML = `
        <div style="text-align: center; padding: 40px 20px; background: #fff; border-radius: 12px; border: 1px solid #e1e8ed; margin-top: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="font-size: 52px; line-height: 1; margin-bottom: 16px;">${icon || '🔒'}</div>
            <h3 style="color: #2c3e50; font-size: 1.5rem; margin-bottom: 12px; font-weight: 700;">${title || 'Convocatoria / Formulario Cerrado'}</h3>
            <p style="color: #555; font-size: 1.05rem; max-width: 480px; margin: 0 auto 24px; line-height: 1.6;">
                ${closed_message || 'El plazo para completar este formulario no está disponible en este momento o ha finalizado.'}
            </p>
            ${backAction}
        </div>
    `;

    const container = document.querySelector(containerSelector) || document.body;
    container.appendChild(notice);
}

function applyTokenGateUI({ title, icon, message, formSelector, containerSelector, backHref }) {
    hideFormsAndActions(formSelector);

    const backAction = backHref
        ? `<div style="display: flex; justify-content: center; gap: 12px; flex-wrap: wrap;">
                <a href="${backHref}" style="display: inline-block; background-color: #2c3e50; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 0.95rem; transition: background 0.2s ease;">
                    ← Volver a la portada
                </a>
            </div>`
        : '';

    const notice = document.createElement('div');
    notice.className = 'form-token-gate-card';
    notice.innerHTML = `
        <div style="text-align: center; padding: 40px 20px; background: #fff; border-radius: 12px; border: 1px solid #e1e8ed; margin-top: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="font-size: 52px; line-height: 1; margin-bottom: 16px;">${icon || '🔒'}</div>
            <h3 style="color: #2c3e50; font-size: 1.5rem; margin-bottom: 12px; font-weight: 700;">${title || 'Acceso Restringido'}</h3>
            <p style="color: #555; font-size: 1.05rem; max-width: 480px; margin: 0 auto 24px; line-height: 1.6;">
                ${message}
            </p>
            ${backAction}
        </div>
    `;

    const container = document.querySelector(containerSelector) || document.body;
    container.appendChild(notice);
}

function hideFormsAndActions(formSelector) {
    const forms = document.querySelectorAll(formSelector);
    forms.forEach(f => {
        f.style.display = 'none';
        const elements = f.elements;
        for (let i = 0; i < elements.length; i++) {
            elements[i].disabled = true;
        }
    });

    const planBtn = document.getElementById('planification-btn-container');
    if (planBtn) planBtn.style.display = 'none';
}
