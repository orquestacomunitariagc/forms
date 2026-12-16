import { getAnonClientForForm, getFormTarget, insertFormSubmission, localRegistrySupabase, registrySupabase } from "../../forms-registry.js?v=5";

/**
 * Adaptador de repositorio hacia Supabase usando siempre rol `anon`
 * (sin persistir sesiones de administración del mismo origen).
 * Acepta `{ slug, target: 'cloud' | 'local', client }` o un cliente directo.
 */
export function createSupabaseFormRepository(options = {}) {
    const isDirectClient = options && typeof options.from === "function";
    const fixedClient = isDirectClient ? options : options?.client;

    function getClientForTarget(target) {
        return target === "local" ? localRegistrySupabase : registrySupabase;
    }

    return {
        async insert(table, payload) {
            if (!fixedClient && options?.slug && !options?.target) {
                const { error } = await insertFormSubmission(options.slug, table, payload);
                if (error) {
                    const err = new Error(error.message || "Error al guardar en Supabase");
                    err.code = error.code;
                    err.status = error.status;
                    err.details = error.details;
                    err.hint = error.hint;
                    throw err;
                }
                return;
            }

            let supabase = fixedClient;
            if (!supabase) {
                supabase = getClientForTarget(options?.target || (options?.slug ? getFormTarget(options.slug) : "cloud"));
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
