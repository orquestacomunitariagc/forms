import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";
import { getSupabaseConfig, supabaseConfig } from "./supabase-config.js";

// Cliente Supabase reutilizable para operaciones del registro (Cloud)
export const registrySupabase = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    }
});

// Cliente Supabase secundario para formularios con datos de menores (Self-Hosted).
// Si no hay URL propia configurada, reutiliza `registrySupabase`.
const minorsConfig = getSupabaseConfig("minors");
export const minorsRegistrySupabase = (minorsConfig.url === supabaseConfig.url)
    ? registrySupabase
    : createClient(minorsConfig.url, minorsConfig.anonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });

/**
 * Registro de todos los formularios gestionados en el portal.
 * Fuente única de metadatos estáticos para la portada y el panel de administración.
 */
export const FORMS_REGISTRY = [
    {
        slug: 'asistencia',
        title: 'Ficha de participación',
        category: 'Orquesta y Coro',
        description: 'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC.',
        href: 'asistencia/index.html',
        table: 'respuestas_asistencia',
        icon: '🎵',
        defaultPublished: false,
        defaultAccessType: 'group'
    },
    {
        slug: 'ensayos_tarde',
        title: 'Ensayos de tarde',
        category: 'Orquesta',
        description: 'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        href: 'ensayos_tarde/index.html',
        table: 'respuestas_ensayos_tarde',
        icon: '🎻',
        defaultPublished: false,
        defaultAccessType: 'group'
    },
    {
        slug: 'coro_infantil',
        title: 'Coro Infantil OCGC',
        category: 'Infantil y Juvenil',
        description: 'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        href: 'coro_infantil_ocgc/index.html',
        table: 'inscripciones_coro_infantil',
        target: 'minors',
        icon: '👶',
        defaultPublished: false,
        defaultAccessType: 'public'
    },
    {
        slug: 'tenores_bajos',
        title: 'Convocatoria Tenores y Bajos',
        category: 'Coro',
        description: 'Ficha de participación para tenores y bajos: datos de contacto, tipo de voz y disponibilidad de ensayos.',
        href: 'tenores_bajos/index.html',
        table: 'respuestas_tenores_bajos',
        icon: '🎼',
        defaultPublished: false,
        defaultAccessType: 'public',
        showInPortal: true
    },
    {
        slug: 'registro',
        title: 'Registro de Miembro',
        category: 'Censo OCGC',
        description: 'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro (invitación nominal).',
        href: 'registro/index.html',
        table: 'miembros',
        icon: '📝',
        defaultPublished: true,
        defaultAccessType: 'invite',
        showInPortal: false
    },
    {
        slug: 'registro_coro_infantil',
        title: 'Registro Coro Infantil',
        category: 'General',
        description: 'Formulario de registro para el Coro Infantil.',
        href: 'registro_coro_infantil/index.html',
        table: 'respuestas_registro_coro_infantil',
        target: 'minors',
        icon: '📝👶',
        defaultPublished: true,
        defaultAccessType: 'public'
    },

];

export function getFormTarget(slug) {
    return FORMS_REGISTRY.find(f => f.slug === slug)?.target || 'cloud';
}

export function getRegistryClientForForm(slug) {
    return getFormTarget(slug) === 'minors' ? minorsRegistrySupabase : registrySupabase;
}

/**
 * Consulta el estado de todos los formularios en Supabase.
 * Devuelve un mapa indexado por slug: { [slug]: { published: boolean, title, closed_message, ... } }
 */
export async function fetchAllFormSettings(client = registrySupabase, minorsClient = minorsRegistrySupabase) {
    try {
        const [{ data, error }, minorsRes] = await Promise.all([
            client.from('form_settings').select('*'),
            minorsClient && minorsClient !== client
                ? minorsClient.from('form_settings').select('*')
                : Promise.resolve({ data: [], error: null })
        ]);

        if (error) {
            console.warn('[forms-registry] form_settings no disponible, usando configuración por defecto:', error.message);
            return buildDefaultSettingsMap();
        }

        const map = {};
        (data || []).forEach(row => {
            if (getFormTarget(row.slug) !== 'minors' || minorsClient === client) {
                map[row.slug] = row;
            }
        });
        if (!minorsRes?.error) {
            (minorsRes?.data || []).forEach(row => {
                if (getFormTarget(row.slug) === 'minors') {
                    map[row.slug] = row;
                }
            });
        }

        // Asegurar que formularios registrados que no estén aún en BD tengan fallback
        FORMS_REGISTRY.forEach(form => {
            if (!map[form.slug]) {
                map[form.slug] = {
                    slug: form.slug,
                    title: form.title,
                    description: form.description,
                    published: form.defaultPublished,
                    access_type: form.defaultAccessType || 'public',
                    closed_message: 'Este formulario se encuentra cerrado actualmente.'
                };
            }
        });

        return map;
    } catch (err) {
        console.warn('[forms-registry] Error de conexión al consultar form_settings:', err);
        return buildDefaultSettingsMap();
    }
}

/**
 * Consulta la configuración de un formulario individual (publicado, mensaje y tipo de acceso).
 */
export async function getFormSettings(slug, client = getRegistryClientForForm(slug)) {
    try {
        const { data, error } = await client
            .from('form_settings')
            .select('slug, title, description, published, closed_message, access_type')
            .eq('slug', slug)
            .maybeSingle();

        const def = FORMS_REGISTRY.find(f => f.slug === slug);

        if (error) {
            return {
                slug,
                published: false,
                closed_message: 'No se pudo verificar el estado del formulario. Inténtalo de nuevo en unos minutos.',
                access_type: 'token'
            };
        }

        if (!data) {
            return {
                slug,
                published: def ? def.defaultPublished : false,
                closed_message: null,
                access_type: def ? (def.defaultAccessType || 'public') : 'public'
            };
        }

        return {
            slug: data.slug,
            published: Boolean(data.published),
            closed_message: data.closed_message || null,
            access_type: data.access_type || (def ? def.defaultAccessType : 'public') || 'public'
        };
    } catch (err) {
        console.warn('[forms-registry] Error de conexión al consultar form_settings:', err);
        // Si no se puede verificar la configuración, el formulario queda cerrado.
        return {
            slug,
            published: false,
            closed_message: 'No se pudo verificar el estado del formulario. Inténtalo de nuevo en unos minutos.',
            access_type: 'token'
        };
    }
}

/**
 * Comprueba el estado de publicación de un formulario individual.
 */
export async function isFormPublished(slug, client = getRegistryClientForForm(slug)) {
    const s = await getFormSettings(slug, client);
    return {
        published: s.published,
        closed_message: s.closed_message
    };
}

/**
 * Actualiza o inserta el estado de publicación de un formulario.
 * Requiere cliente autenticado en Supabase.
 */
export async function setFormPublished(slug, published, client = getRegistryClientForForm(slug)) {
    const regItem = FORMS_REGISTRY.find(f => f.slug === slug);
    const title = regItem ? regItem.title : slug;
    const description = regItem ? regItem.description : '';

    const payload = {
        slug,
        title,
        description,
        published: Boolean(published),
        updated_at: new Date().toISOString()
    };

    const { data, error } = await client
        .from('form_settings')
        .upsert(payload, { onConflict: 'slug' })
        .select()
        .single();

    if (error) {
        throw error;
    }
    return data;
}

/**
 * Actualiza el tipo de acceso de un formulario ('public', 'group', 'token' o
 * 'invite'). Usa upsert para que funcione también con formularios recién
 * registrados que aún no tienen fila en `form_settings`.
 * Requiere cliente autenticado en Supabase.
 */
export async function setFormAccessType(slug, accessType, client = getRegistryClientForForm(slug)) {
    const regItem = FORMS_REGISTRY.find(f => f.slug === slug);
    const payload = {
        slug,
        access_type: accessType,
        updated_at: new Date().toISOString()
    };

    if (regItem) {
        payload.title = regItem.title;
        payload.description = regItem.description;
    }

    const { data, error } = await client
        .from('form_settings')
        .upsert(payload, { onConflict: 'slug' })
        .select()
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// =============================================================================
// GESTIÓN Y VALIDACIÓN DE TOKENS (GRUPO Y NOMINAL)
// =============================================================================

/**
 * Valida un token para un formulario dado.
 * Devuelve { valid: boolean, reason?: string, data?: object }
 */
export async function validateFormToken(slug, token, client = getRegistryClientForForm(slug)) {
    if (!token || typeof token !== 'string' || !token.trim()) {
        return { valid: false, reason: 'missing_token' };
    }

    try {
        const { data, error } = await client.rpc('validar_token_formulario', {
            p_slug: slug,
            p_token: token.trim()
        });

        if (error) {
            console.warn('[forms-registry] Error al validar token:', error.message);
            return { valid: false, reason: 'db_error', message: error.message };
        }

        if (!data || data.valid !== true) {
            return { valid: false, reason: data?.reason || 'not_found' };
        }

        return { valid: true, data: data.data };
    } catch (err) {
        console.warn('[forms-registry] Error de red al validar token:', err);
        return { valid: false, reason: 'network_error', message: err.message };
    }
}

/**
 * Registra el uso de un token tras el envío exitoso de un formulario.
 * La operación es atómica en la base de datos (RPC).
 */
export async function recordTokenUsage(slug, token, client = getRegistryClientForForm(slug)) {
    if (!token) return { consumed: false };
    try {
        const { data, error } = await client.rpc('consumir_token_formulario', {
            p_slug: slug,
            p_token: token
        });
        if (error) throw error;
        return data || { consumed: false };
    } catch (err) {
        console.warn('[forms-registry] Advertencia: no se pudo registrar uso de token:', err);
        return { consumed: false };
    }
}

/**
 * Consulta todos los tokens de un formulario (panel de administración).
 */
export async function fetchTokensForForm(slug, client = getRegistryClientForForm(slug)) {
    const { data, error } = await client
        .from('form_tokens')
        .select('*')
        .eq('form_slug', slug)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
}

/**
 * Crea un nuevo token (de grupo o nominal).
 * Genera un código token único automáticamente si no se especifica.
 */
export async function createFormToken({ form_slug, token_type = 'group', recipient_name = null, description = null, custom_token = null }, client = getRegistryClientForForm(form_slug)) {
    const generated = custom_token || (token_type === 'group'
        ? `grp_${randomHex(18)}`
        : `nom_${randomHex(18)}`);

    const payload = {
        form_slug,
        token: generated,
        token_type,
        recipient_name: recipient_name ? recipient_name.trim() : null,
        description: description ? description.trim() : null,
        is_active: true,
        is_used: false,
        usage_count: 0
    };

    const { data, error } = await client
        .from('form_tokens')
        .insert(payload)
        .select()
        .single();

    if (error) throw error;
    return data;
}

/**
 * Activa o desactiva un token existente desde el panel de administración.
 */
export async function toggleTokenActive(tokenId, isActive, client = registrySupabase) {
    const { data, error } = await client
        .from('form_tokens')
        .update({ is_active: Boolean(isActive) })
        .eq('id', tokenId)
        .select()
        .single();

    if (error) throw error;
    return data;
}

/**
 * Elimina un token.
 */
export async function deleteFormToken(tokenId, client = registrySupabase) {
    const { error } = await client
        .from('form_tokens')
        .delete()
        .eq('id', tokenId);

    if (error) throw error;
    return true;
}

function randomHex(bytes = 16) {
    const data = new Uint8Array(bytes);
    crypto.getRandomValues(data);
    return Array.from(data, byte => byte.toString(16).padStart(2, '0')).join('');
}

function buildDefaultSettingsMap() {
    const map = {};
    FORMS_REGISTRY.forEach(form => {
        map[form.slug] = {
            slug: form.slug,
            title: form.title,
            description: form.description,
            published: form.defaultPublished,
            access_type: form.defaultAccessType || 'public',
            closed_message: 'Este formulario se encuentra cerrado actualmente.'
        };
    });
    return map;
}
