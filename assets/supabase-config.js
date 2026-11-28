
// Detección automática del entorno:
// true si se ejecuta en local (localhost, 127.0.0.1 o protocolo file:)
// false si se ejecuta en producción (GitHub Pages)
export const isLocalEnvironment = typeof window !== 'undefined' && Boolean(
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.protocol === 'file:'
);

// ---------------------------------------------------------------------------
// 1. Configuración de PRODUCCIÓN (Datos reales en GitHub Pages)
// ---------------------------------------------------------------------------
const PROD_CONFIG = {
    url: "SUPABASE_URL_PLACEHOLDER",
    anonKey: "SUPABASE_ANON_KEY_PLACEHOLDER"
};

// ---------------------------------------------------------------------------
// 2. Configuración de DESARROLLO (Pruebas locales)
// ---------------------------------------------------------------------------
// Pega aquí la URL y Anon Key de tu nuevo proyecto de Supabase (Dev).
// Cuando abras la web en tu ordenador, se conectará a este proyecto automáticamente.
const DEV_CONFIG = {
    url: "https://whnitrenvozmetwlvgyv.supabase.co",
    anonKey: "sb_publishable_2NL1WvOn9OpdRsIbZCY24g_QbIaQ6rG"
};

const hasValidDevConfig = Boolean(
    DEV_CONFIG.url &&
    !DEV_CONFIG.url.includes("PLACEHOLDER") &&
    DEV_CONFIG.anonKey &&
    !DEV_CONFIG.anonKey.includes("PLACEHOLDER")
);

export const supabaseConfig = (isLocalEnvironment && hasValidDevConfig)
    ? DEV_CONFIG
    : PROD_CONFIG;

if (typeof console !== 'undefined') {
    if (isLocalEnvironment && hasValidDevConfig) {
        console.info("%c[Supabase] Conectado al entorno de DESARROLLO (Local)", "color: #b45309; font-weight: bold;");
    } else if (isLocalEnvironment && !hasValidDevConfig) {
        console.warn("[Supabase] Ejecutando en local pero DEV_CONFIG no tiene credenciales válidas aún. Usando PRODUCCIÓN como fallback.");
    }
}
