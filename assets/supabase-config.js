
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
// Las credenciales locales se generan en `assets/supabase-dev.local.js`
// (ignorado por Git) ejecutando `npm run db:local:sync`.
let DEV_CONFIG = {
    url: "SUPABASE_DEV_URL_PLACEHOLDER",
    anonKey: "SUPABASE_DEV_ANON_KEY_PLACEHOLDER"
};

if (isLocalEnvironment) {
    try {
        const localModule = await import("./supabase-dev.local.js");
        if (localModule?.DEV_CONFIG) {
            DEV_CONFIG = localModule.DEV_CONFIG;
        }
    } catch {
        // Sin configuración local generada todavía.
    }
}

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
