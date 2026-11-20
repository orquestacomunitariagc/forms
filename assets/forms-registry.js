import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { supabaseConfig } from "./supabase-config.js";

// Cliente Supabase reutilizable para operaciones del registro
export const registrySupabase = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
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
        defaultPublished: true
    },
    {
        slug: 'ensayos_tarde',
        title: 'Ensayos de tarde',
        category: 'Orquesta',
        description: 'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        href: 'ensayos_tarde/index.html',
        table: 'respuestas_ensayos_tarde',
        icon: '🎻',
        defaultPublished: true
    },
    {
        slug: 'coro_infantil',
        title: 'Coro Infantil OCGC',
        category: 'Infantil y Juvenil',
        description: 'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        href: 'coro_infantil/index.html',
        table: 'inscripciones_coro_infantil',
        icon: '👶',
        defaultPublished: true
    }
];

/**
 * Consulta el estado de todos los formularios en Supabase.
 * Devuelve un mapa indexado por slug: { [slug]: { published: boolean, title, closed_message, ... } }
 */
export async function fetchAllFormSettings(client = registrySupabase) {
    try {
        const { data, error } = await client
            .from('form_settings')
            .select('*');

        if (error) {
            console.warn('[forms-registry] form_settings no disponible, usando configuración por defecto:', error.message);
            return buildDefaultSettingsMap();
        }

        const map = {};
        (data || []).forEach(row => {
            map[row.slug] = row;
        });

        // Asegurar que formularios registrados que no estén aún en BD tengan fallback
        FORMS_REGISTRY.forEach(form => {
            if (!map[form.slug]) {
                map[form.slug] = {
                    slug: form.slug,
                    title: form.title,
                    description: form.description,
                    published: form.defaultPublished,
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
 * Comprueba el estado de publicación de un formulario individual.
 */
export async function isFormPublished(slug, client = registrySupabase) {
    try {
        const { data, error } = await client
            .from('form_settings')
            .select('published, closed_message')
            .eq('slug', slug)
            .maybeSingle();

        if (error) {
            console.warn(`[forms-registry] Advertencia en "${slug}":`, error.message);
            const def = FORMS_REGISTRY.find(f => f.slug === slug);
            return { published: def ? def.defaultPublished : true, closed_message: null };
        }

        if (!data) {
            const def = FORMS_REGISTRY.find(f => f.slug === slug);
            return { published: def ? def.defaultPublished : true, closed_message: null };
        }

        return {
            published: Boolean(data.published),
            closed_message: data.closed_message || null
        };
    } catch (err) {
        console.warn(`[forms-registry] Error de red en "${slug}":`, err);
        const def = FORMS_REGISTRY.find(f => f.slug === slug);
        return { published: def ? def.defaultPublished : true, closed_message: null };
    }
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

function buildDefaultSettingsMap() {
    const map = {};
    FORMS_REGISTRY.forEach(form => {
        map[form.slug] = {
            slug: form.slug,
            title: form.title,
            description: form.description,
            published: form.defaultPublished,
            closed_message: 'Este formulario se encuentra cerrado actualmente.'
        };
    });
    return map;
}
