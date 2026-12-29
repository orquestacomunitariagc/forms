import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";
import { getSupabaseConfig, supabaseConfig } from "./supabase-config.js";

// Cliente Supabase reutilizable para operaciones del registro (Cloud)
export const registrySupabase = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
        storageKey: 'ocgc-registry-cloud',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    }
});

// Cliente Supabase secundario para el servidor propio ('local').
// Si no hay URL propia configurada, reutiliza `registrySupabase`.
const localServerConfig = getSupabaseConfig("local");
export const localRegistrySupabase = (localServerConfig.url === supabaseConfig.url)
    ? registrySupabase
    : createClient(localServerConfig.url, localServerConfig.anonKey, {
        auth: {
            storageKey: 'ocgc-registry-local',
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });

const resolvedTargetCache = new Map();
const availabilityCache = new Map();
const AVAILABILITY_TTL_MS = 10000;

export function hasSeparateLocalServer() {
    return localServerConfig.url !== supabaseConfig.url;
}

async function probeDatabaseOnce(cfg, normalized, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const res = await fetch(`${cfg.url}/rest/v1/form_settings?select=slug&limit=1`, {
            method: 'GET',
            headers: {
                apikey: cfg.anonKey,
                Authorization: `Bearer ${cfg.anonKey}`
            },
            cache: 'no-store',
            signal: controller.signal
        });
        if (res.status >= 500) {
            return { available: false, target: normalized, reason: 'server_error', status: res.status };
        }
        return { available: true, target: normalized, status: res.status };
    } catch (err) {
        return {
            available: false,
            target: normalized,
            reason: err?.name === 'AbortError' ? 'timeout' : 'unreachable'
        };
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Comprueba si la base de datos destino ('cloud' o 'local') está disponible y responde.
 * Incluye un reintento automático para tolerar arranques en frío de DNS/TLS.
 */
export async function checkDatabaseAvailability(target = 'cloud', { timeoutMs = 8000, retries = 1, force = false } = {}) {
    const normalized = (target === 'local' && hasSeparateLocalServer()) ? 'local' : 'cloud';
    const cached = availabilityCache.get(normalized);
    if (!force && cached && (Date.now() - cached.checkedAt) < AVAILABILITY_TTL_MS) {
        return cached.result;
    }

    const cfg = normalized === 'local' ? localServerConfig : supabaseConfig;
    let result = await probeDatabaseOnce(cfg, normalized, timeoutMs);

    for (let attempt = 0; !result.available && attempt < retries; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        result = await probeDatabaseOnce(cfg, normalized, timeoutMs);
    }

    availabilityCache.set(normalized, { checkedAt: Date.now(), result });
    return result;
}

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
        icon: '📝👶',
        defaultPublished: false,
        defaultAccessType: 'group'
    },
    {
        slug: 'pruebas_coro',
        title: 'Pruebas de Coro',
        category: 'General',
        description: 'Formulario de inscripción a las pruebas de coro.',
        href: 'pruebas_coro/index.html',
        table: 'pruebas_coro',
        icon: '🎼',
        defaultPublished: false,
        defaultAccessType: 'public'
    },
];

export function getFormTarget(slug) {
    if (resolvedTargetCache.has(slug)) {
        return resolvedTargetCache.get(slug);
    }
    return FORMS_REGISTRY.find(f => f.slug === slug)?.target || 'cloud';
}

export async function resolveFormTarget(slug) {
    if (resolvedTargetCache.has(slug)) {
        return resolvedTargetCache.get(slug);
    }
    const settings = await getFormSettings(slug);
    return settings.db_target || 'cloud';
}

export function getRegistryClientForForm(slug) {
    return getFormTarget(slug) === 'local' ? localRegistrySupabase : registrySupabase;
}

let lastScheduleSyncAt = 0;
const SCHEDULE_SYNC_TTL_MS = 30000;

async function syncFormSchedules(client, { force = false } = {}) {
    if (!force && (Date.now() - lastScheduleSyncAt) < SCHEDULE_SYNC_TTL_MS) {
        return;
    }
    try {
        await client.rpc('sincronizar_horarios_formularios');
        lastScheduleSyncAt = Date.now();
    } catch {
        // Ignorar si la migración 0011 aún no está aplicada
    }
}

/**
 * Consulta el estado de todos los formularios en Supabase (Cloud es el catálogo maestro).
 * Devuelve un mapa indexado por slug: { [slug]: { published, access_type, db_target, ... } }
 */
export async function fetchAllFormSettings(client = registrySupabase) {
    try {
        await syncFormSchedules(client, { force: true });
        const { data, error } = await client
            .from('form_settings')
            .select('*');

        if (error) {
            console.warn('[forms-registry] form_settings no disponible, usando configuración por defecto:', error.message);
            return buildDefaultSettingsMap();
        }

        const map = {};
        (data || []).forEach(row => {
            const dbTarget = row.db_target === 'local' ? 'local' : 'cloud';
            resolvedTargetCache.set(row.slug, dbTarget);
            map[row.slug] = { ...row, db_target: dbTarget };
        });

        // Asegurar que formularios registrados que no estén aún en BD tengan fallback
        FORMS_REGISTRY.forEach(form => {
            if (!map[form.slug]) {
                const fallbackTarget = form.target || 'cloud';
                map[form.slug] = {
                    slug: form.slug,
                    title: form.title,
                    description: form.description,
                    published: form.defaultPublished,
                    access_type: form.defaultAccessType || 'public',
                    db_target: fallbackTarget,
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
 * Consulta la configuración de un formulario individual (publicado, mensaje, tipo de acceso y db_target).
 */
export async function getFormSettings(slug, client = registrySupabase) {
    try {
        await syncFormSchedules(client);
        let { data, error } = await client
            .from('form_settings')
            .select('slug, title, description, published, closed_message, access_type, db_target, open_at, close_at, updated_at')
            .eq('slug', slug)
            .maybeSingle();

        // Compatibilidad si aún no se aplicaron las migraciones 0009 / 0011
        if (error && /db_target|open_at|close_at/i.test(error.message || '')) {
            ({ data, error } = await client
                .from('form_settings')
                .select('slug, title, description, published, closed_message, access_type')
                .eq('slug', slug)
                .maybeSingle());
        }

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
            const fallbackTarget = def?.target || 'cloud';
            resolvedTargetCache.set(slug, fallbackTarget);
            return {
                slug,
                published: def ? def.defaultPublished : false,
                closed_message: null,
                access_type: def ? (def.defaultAccessType || 'public') : 'public',
                db_target: fallbackTarget,
                open_at: null,
                close_at: null
            };
        }

        const dbTarget = data.db_target === 'local' ? 'local' : 'cloud';
        resolvedTargetCache.set(slug, dbTarget);
        return {
            slug: data.slug,
            published: Boolean(data.published),
            closed_message: data.closed_message || null,
            access_type: data.access_type || (def ? def.defaultAccessType : 'public') || 'public',
            db_target: dbTarget,
            open_at: data.open_at || null,
            close_at: data.close_at || null,
            updated_at: data.updated_at || null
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
export async function isFormPublished(slug, client = registrySupabase) {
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
export async function setFormPublished(slug, published, client = registrySupabase) {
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
export async function setFormAccessType(slug, accessType, client = registrySupabase) {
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

/**
 * Actualiza la base de datos destino de un formulario ('cloud' o 'local').
 * Requiere cliente autenticado en Supabase.
 */
export async function setFormDbTarget(slug, dbTarget, client = registrySupabase) {
    const normalized = dbTarget === 'local' ? 'local' : 'cloud';
    const regItem = FORMS_REGISTRY.find(f => f.slug === slug);
    const payload = {
        slug,
        db_target: normalized,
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
    resolvedTargetCache.set(slug, normalized);
    return data;
}

/**
 * Actualiza la programación de apertura y cierre de un formulario.
 * Requiere cliente autenticado en Supabase.
 */
export async function setFormSchedule(slug, { open_at = null, close_at = null, published } = {}, client = registrySupabase) {
    const regItem = FORMS_REGISTRY.find(f => f.slug === slug);
    const payload = {
        slug,
        open_at: open_at || null,
        close_at: close_at || null,
        updated_at: new Date().toISOString()
    };

    if (published !== undefined) {
        payload.published = Boolean(published);
    }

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

/**
 * Devuelve el cliente Supabase anónimo correspondiente al `db_target` actual del formulario.
 */
export async function getAnonClientForForm(slug) {
    const target = await resolveFormTarget(slug);
    return target === 'local' ? localRegistrySupabase : registrySupabase;
}

function isTransientDbFailure(error) {
    if (!error) return false;
    const status = Number(error.status || 0);
    if (status >= 500) return true;
    // Errores de Postgres / PostgREST (4xx o códigos SQLSTATE como 23505, 42501) NO son fallos de conexión
    if (error.code && /^[0-9A-Z]{5}$/i.test(String(error.code))) return false;
    if (status >= 400 && status < 500) return false;
    const msg = String(error.message || error);
    return /failed to fetch|networkerror|load failed|fetch|timeout|abort|econnrefused|enotfound|unreachable/i.test(msg) || !error.code;
}

/**
 * Inserta una respuesta en la base de datos configurada para el formulario.
 * Si apunta al servidor propio ('local') y este no responde por red/timeout/5xx,
 * guarda la respuesta en la nube ('cloud') como respaldo automático.
 */
export async function insertFormSubmission(slug, table, payload) {
    const target = await resolveFormTarget(slug);

    if (target === 'local' && hasSeparateLocalServer()) {
        try {
            const { error: localError } = await localRegistrySupabase.from(table).insert(payload);
            if (!localError) {
                return { error: null, usedFallback: false };
            }
            if (!isTransientDbFailure(localError)) {
                return { error: localError, usedFallback: false };
            }
            console.warn(`[forms-registry] Servidor local inaccesible al guardar "${slug}", usando Cloud como respaldo:`, localError.message);
        } catch (err) {
            console.warn(`[forms-registry] Excepción al guardar "${slug}" en servidor local, usando Cloud como respaldo:`, err);
        }

        const { error: cloudError } = await registrySupabase.from(table).insert(payload);
        return { error: cloudError || null, usedFallback: !cloudError };
    }

    const { error } = await registrySupabase.from(table).insert(payload);
    return { error: error || null, usedFallback: false };
}

// =============================================================================
// GESTIÓN Y VALIDACIÓN DE TOKENS (GRUPO Y NOMINAL)
// =============================================================================

/**
 * Valida un token para un formulario dado.
 * Si el formulario apunta a 'local' y el servidor propio no responde (o no tiene el token),
 * hace respaldo automático contra Cloud para no bloquear el acceso del usuario.
 * Devuelve { valid: boolean, reason?: string, data?: object }
 */
export async function validateFormToken(slug, token, customClient = null) {
    if (!token || typeof token !== 'string' || !token.trim()) {
        return { valid: false, reason: 'missing_token' };
    }

    const cleanToken = token.trim();

    async function callValidateRpc(client) {
        const { data, error } = await client.rpc('validar_token_formulario', {
            p_slug: slug,
            p_token: cleanToken
        });
        if (error) {
            if (isTransientDbFailure(error)) {
                return { transientError: true, message: error.message };
            }
            return { valid: false, reason: 'db_error', message: error.message };
        }
        if (!data || data.valid !== true) {
            return { valid: false, reason: data?.reason || 'not_found' };
        }
        return { valid: true, data: data.data };
    }

    if (customClient) {
        try {
            const res = await callValidateRpc(customClient);
            return res.transientError
                ? { valid: false, reason: 'network_error', message: res.message }
                : res;
        } catch (err) {
            return { valid: false, reason: 'network_error', message: err.message };
        }
    }

    const target = await resolveFormTarget(slug);
    if (target === 'local' && hasSeparateLocalServer()) {
        try {
            const localRes = await callValidateRpc(localRegistrySupabase);
            if (localRes.valid) return localRes;
            if (!localRes.transientError && localRes.reason !== 'not_found') {
                return localRes;
            }
            console.warn(`[forms-registry] Validación de token en servidor local (${localRes.reason || 'error'}), intentando respaldo en Cloud.`);
        } catch (err) {
            console.warn('[forms-registry] Servidor local inaccesible al validar token, usando respaldo en Cloud:', err);
        }
    }

    try {
        const cloudRes = await callValidateRpc(registrySupabase);
        return cloudRes.transientError
            ? { valid: false, reason: 'network_error', message: cloudRes.message }
            : cloudRes;
    } catch (err) {
        console.warn('[forms-registry] Error de red al validar token:', err);
        return { valid: false, reason: 'network_error', message: err.message };
    }
}

/**
 * Registra el uso de un token tras el envío exitoso de un formulario.
 * La operación es atómica en la base de datos (RPC).
 */
export async function recordTokenUsage(slug, token, customClient = null) {
    if (!token) return { consumed: false };
    const cleanToken = token.trim();

    if (customClient) {
        try {
            const { data, error } = await customClient.rpc('consumir_token_formulario', {
                p_slug: slug,
                p_token: cleanToken
            });
            if (error) throw error;
            return data || { consumed: false };
        } catch (err) {
            console.warn('[forms-registry] Advertencia: no se pudo registrar uso de token:', err);
            return { consumed: false };
        }
    }

    const target = await resolveFormTarget(slug);
    if (target === 'local' && hasSeparateLocalServer()) {
        try {
            const { data, error } = await localRegistrySupabase.rpc('consumir_token_formulario', {
                p_slug: slug,
                p_token: cleanToken
            });
            if (!error && data?.consumed) {
                return data;
            }
        } catch {
            // Intentar respaldo en Cloud
        }
    }

    try {
        const { data, error } = await registrySupabase.rpc('consumir_token_formulario', {
            p_slug: slug,
            p_token: cleanToken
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
