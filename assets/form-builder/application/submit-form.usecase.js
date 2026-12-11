import { validateFormSchema } from "../domain/piece-types.js";
import { validateFormValues } from "../domain/validation.js";
import { buildSubmissionPayload } from "../domain/payload-mapper.js";

/**
 * Caso de uso: validar, verificar apertura/token, persistir y cerrar envío.
 * Capa de Aplicación: depende únicamente de Dominio y puertos inyectados.
 *
 * @param {object} params
 * @param {object} params.schema - Definición declarativa del formulario
 * @param {object} params.values - Valores actuales del formulario
 * @param {{ verifyBeforeSubmit(slug: string): Promise<boolean>, completeSubmission(slug: string, thankYouUrl?: string): Promise<void> }} params.gatePort
 * @param {{ insert(table: string, payload: object): Promise<void> }} params.repositoryPort
 * @returns {Promise<{ ok: boolean, stage?: string, errors?: Record<string, string>, error?: Error }>}
 */
export async function submitForm({ schema, values, gatePort, repositoryPort }) {
    const schemaCheck = validateFormSchema(schema);
    if (!schemaCheck.valid) {
        return {
            ok: false,
            stage: "schema",
            error: new Error(schemaCheck.errors.join(" "))
        };
    }

    const validation = validateFormValues(schema, values);
    if (!validation.valid) {
        return {
            ok: false,
            stage: "validation",
            errors: validation.errors
        };
    }

    if (gatePort && typeof gatePort.verifyBeforeSubmit === "function") {
        const allowed = await gatePort.verifyBeforeSubmit(schema.slug);
        if (!allowed) {
            return { ok: false, stage: "gate" };
        }
    }

    const payload = typeof schema.transformPayload === "function"
        ? schema.transformPayload(buildSubmissionPayload(schema, values), values)
        : buildSubmissionPayload(schema, values);

    try {
        await repositoryPort.insert(schema.table, payload);
    } catch (error) {
        return {
            ok: false,
            stage: "repository",
            error
        };
    }

    if (gatePort && typeof gatePort.completeSubmission === "function") {
        await gatePort.completeSubmission(schema.slug, schema.thankYouUrl || "thank-you.html");
    }

    return { ok: true, payload };
}
