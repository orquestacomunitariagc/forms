/**
 * Evaluador puro de condiciones de visibilidad y obligatoriedad (`showIf` / `requiredIf`).
 * Capa de Dominio: sin dependencias externas.
 *
 * Formatos soportados:
 *   - { field: "attendanceCommitment", equals: "no" }
 *   - { field: "familyType", notEquals: "monoparental" }
 *   - { field: "voiceType", in: ["Tenor", "Bajo"] }
 *   - { field: "readPlanification", truthy: true }
 *   - { field: "readPlanification", falsy: true }
 *   - { and: [ ...reglas ] }
 *   - { or: [ ...reglas ] }
 *   - function(values) => boolean
 */
export function evaluateCondition(rule, values = {}) {
    if (!rule) return true;
    if (typeof rule === "function") {
        return Boolean(rule(values));
    }
    if (Array.isArray(rule)) {
        return rule.every((item) => evaluateCondition(item, values));
    }
    if (typeof rule !== "object") {
        return true;
    }

    if (Array.isArray(rule.and)) {
        return rule.and.every((sub) => evaluateCondition(sub, values));
    }
    if (Array.isArray(rule.or)) {
        return rule.or.some((sub) => evaluateCondition(sub, values));
    }

    const actual = rule.field ? values[rule.field] : undefined;

    if ("equals" in rule) {
        return actual === rule.equals;
    }
    if ("notEquals" in rule) {
        return actual !== rule.notEquals;
    }
    if ("in" in rule && Array.isArray(rule.in)) {
        return rule.in.includes(actual);
    }
    if (rule.truthy) {
        return Boolean(actual) && (!Array.isArray(actual) || actual.length > 0);
    }
    if (rule.falsy) {
        return !actual || (Array.isArray(actual) && actual.length === 0);
    }

    return true;
}

export function isPieceVisible(conditions, values) {
    if (!conditions || conditions.length === 0) return true;
    return conditions.every((cond) => evaluateCondition(cond, values));
}
