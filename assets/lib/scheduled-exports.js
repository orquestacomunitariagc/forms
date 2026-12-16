const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ALLOWED_EXPORT_FORMATS = ["pdf", "xlsx", "csv"];

/**
 * Parsea y valida una lista de correos separados por comas, punto y coma o saltos de línea.
 * Devuelve { emails, invalid } sin duplicados.
 */
export function parseEmailList(raw) {
    const tokens = String(raw || "")
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);

    const emails = [];
    const invalid = [];
    const seen = new Set();

    for (const token of tokens) {
        if (!EMAIL_RE.test(token)) {
            invalid.push(token);
            continue;
        }
        if (!seen.has(token)) {
            seen.add(token);
            emails.push(token);
        }
    }

    return { emails, invalid };
}

/**
 * Normaliza y filtra los formatos de exportación seleccionados.
 */
export function normalizeExportFormats(formats) {
    const list = Array.isArray(formats) ? formats : [];
    const seen = new Set();
    const result = [];
    for (const f of list) {
        const norm = String(f || "").trim().toLowerCase();
        if (ALLOWED_EXPORT_FORMATS.includes(norm) && !seen.has(norm)) {
            seen.add(norm);
            result.push(norm);
        }
    }
    return result;
}

/**
 * Resuelve los metadatos de exportación de un formulario del registro.
 * Permite trabajar tanto con los formularios actuales como con futuros formularios
 * añadidos a FORMS_REGISTRY o form_settings.
 */
export function resolveExportTargetMeta(slug, formsRegistry = [], formSettingsMap = {}) {
    const reg = formsRegistry.find((f) => f.slug === slug);
    const setting = formSettingsMap[slug] || {};
    const tableName = reg?.table || setting.table_name || `respuestas_${slug}`;
    const title = setting.title || reg?.title || slug;
    const dbTarget = setting.db_target === "local" ? "local" : (reg?.target === "local" ? "local" : "cloud");
    return {
        slug,
        tableName,
        title,
        dbTarget,
        closeAt: setting.close_at || null
    };
}
