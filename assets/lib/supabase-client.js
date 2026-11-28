import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { supabaseConfig } from "../supabase-config.js";

/**
 * Cliente público: no guarda sesión. Úsalo en formularios abiertos y en las
 * llamadas RPC que no necesitan un usuario autenticado.
 */
export const supabasePublic = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    }
});

/**
 * Cliente con sesión persistente para el alta y el acceso de miembros.
 */
export const supabaseAuth = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "ocgc-member-auth"
    }
});

export function getSupabaseConfig() {
    return supabaseConfig;
}
