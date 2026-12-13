import { getAnonClientForForm, getFormTarget, registrySupabase } from "../../forms-registry.js?v=5";
import { getSupabaseConfig } from "../../supabase-config.js";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";

/**
 * Adaptador de repositorio hacia Supabase usando siempre rol `anon`
 * (sin persistir sesiones de administración del mismo origen).
 * Acepta `{ slug, target: 'cloud' | 'local', client }` o un cliente directo.
 */
export function createSupabaseFormRepository(options = {}) {
    const isDirectClient = options && typeof options.from === "function";
    const fixedClient = isDirectClient ? options : options?.client;

    function getClientForTarget(target) {
        const cfg = getSupabaseConfig(target);
        return createClient(cfg.url, cfg.anonKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        });
    }

    return {
        async insert(table, payload) {
            let supabase = fixedClient;
            if (!supabase) {
                if (options?.slug && !options?.target) {
                    supabase = await getAnonClientForForm(options.slug);
                } else {
                    supabase = getClientForTarget(options?.target || (options?.slug ? getFormTarget(options.slug) : "cloud")) || registrySupabase;
                }
            }
            const { error } = await supabase.from(table).insert(payload);
            if (error) {
                const err = new Error(error.message || "Error al guardar en Supabase");
                err.code = error.code;
                err.status = error.status;
                err.details = error.details;
                err.hint = error.hint;
                throw err;
            }
        }
    };
}
