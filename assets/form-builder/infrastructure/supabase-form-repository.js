import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";
import { getSupabaseConfig } from "../../supabase-config.js";

/**
 * Adaptador de repositorio hacia Supabase usando siempre rol `anon`
 * (sin persistir sesiones de administración del mismo origen).
 * Acepta `{ target: 'cloud' | 'minors', client }` o un cliente directo.
 */
export function createSupabaseFormRepository(options = {}) {
    const isDirectClient = options && typeof options.from === "function";
    let supabase = isDirectClient ? options : options?.client;

    if (!supabase) {
        const cfg = getSupabaseConfig(options?.target || "cloud");
        supabase = createClient(cfg.url, cfg.anonKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        });
    }

    return {
        async insert(table, payload) {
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
