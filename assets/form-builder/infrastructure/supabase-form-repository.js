import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";
import { supabaseConfig } from "../../supabase-config.js";

/**
 * Adaptador de repositorio hacia Supabase usando siempre rol `anon`
 * (sin persistir sesiones de administración del mismo origen).
 */
export function createSupabaseFormRepository(client) {
    const supabase = client || createClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false
        }
    });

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
