import test from "node:test";
import assert from "node:assert/strict";

import { PIECE_TYPES, validateFormSchema } from "../../assets/form-builder/domain/piece-types.js";
import { validateThankYouSchema } from "../../assets/form-builder/domain/thank-you-schema.js";
import { evaluateCondition } from "../../assets/form-builder/domain/conditions.js";
import { validateFormValues, computeAgeAtDate } from "../../assets/form-builder/domain/validation.js";
import { buildSubmissionPayload } from "../../assets/form-builder/domain/payload-mapper.js";
import { submitForm } from "../../assets/form-builder/application/submit-form.usecase.js";

const TENORES_BAJOS_SCHEMA = {
    slug: "tenores_bajos",
    table: "respuestas_tenores_bajos",
    thankYouUrl: "thank-you.html",
    pieces: [
        {
            type: PIECE_TYPES.HEADER,
            title: "Inscripción Pruebas de Acceso – Tenores y Bajos",
            infoList: [{ label: "Lugar", value: "IES La Isleta" }]
        },
        {
            type: PIECE_TYPES.SECTION,
            title: "1. Datos de contacto",
            children: [
                { type: PIECE_TYPES.SHORT_TEXT, name: "fullName", column: "full_name", label: "Nombre", required: true },
                { type: PIECE_TYPES.EMAIL, name: "email", column: "email", label: "Correo", required: true },
                { type: PIECE_TYPES.TEL, name: "phone", column: "phone", label: "Teléfono", required: true, minDigits: 9 }
            ]
        },
        {
            type: PIECE_TYPES.SECTION,
            title: "2. Voz y compromiso",
            children: [
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    name: "voiceType",
                    column: "voice_type",
                    label: "Registro",
                    options: ["Tenor", "Bajo", "No lo sé"],
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "choirExperience",
                    column: "previous_choir_experience",
                    label: "Experiencia previa",
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "attendanceCommitment",
                    column: "attendance_commitment",
                    label: "Compromiso",
                    required: true
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "justification",
                    column: "attendance_justification",
                    label: "Justificación",
                    showIf: { field: "attendanceCommitment", equals: "no" },
                    requiredIf: { field: "attendanceCommitment", equals: "no" }
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "comments",
                    column: "comments",
                    label: "Observaciones",
                    required: false
                }
            ]
        },
        {
            type: PIECE_TYPES.CONSENT_CHECKBOX,
            name: "dataProtection",
            column: "data_protection_accepted",
            label: "RGPD",
            text: "Acepto",
            required: true
        }
    ]
};

test("validateFormSchema acepta un esquema modular válido y rechaza duplicados o tipos inválidos", () => {
    assert.deepEqual(validateFormSchema(TENORES_BAJOS_SCHEMA), { valid: true, errors: [] });

    const invalid = validateFormSchema({
        slug: "test",
        table: "tabla",
        pieces: [
            { type: "pieza_inexistente", name: "a" },
            { type: PIECE_TYPES.SHORT_TEXT, name: "dup" },
            { type: PIECE_TYPES.SHORT_TEXT, name: "dup" }
        ]
    });
    assert.equal(invalid.valid, false);
    assert.equal(invalid.errors.length, 2);
});

test("evaluateCondition soporta equals, notEquals, in, and, or y truthy", () => {
    const values = { familyType: "dos_progenitores", voiceType: "Tenor", readPlan: true };
    assert.equal(evaluateCondition({ field: "familyType", equals: "dos_progenitores" }, values), true);
    assert.equal(evaluateCondition({ field: "familyType", notEquals: "monoparental" }, values), true);
    assert.equal(evaluateCondition({ field: "voiceType", in: ["Tenor", "Bajo"] }, values), true);
    assert.equal(evaluateCondition({ field: "readPlan", truthy: true }, values), true);
    assert.equal(
        evaluateCondition({
            and: [
                { field: "readPlan", truthy: true },
                { or: [{ field: "voiceType", equals: "Soprano" }, { field: "voiceType", equals: "Tenor" }] }
            ]
        }, values),
        true
    );
});

test("validateFormValues exige justificación solo cuando attendanceCommitment es 'no'", () => {
    const baseValues = {
        fullName: "Ana Pérez",
        email: "ana@example.com",
        phone: "600 111 222",
        voiceType: "Tenor",
        choirExperience: "si",
        attendanceCommitment: "si",
        justification: "",
        comments: "",
        dataProtection: true
    };

    assert.equal(validateFormValues(TENORES_BAJOS_SCHEMA, baseValues).valid, true);

    const sinCompromisoSinMotivo = { ...baseValues, attendanceCommitment: "no", justification: "" };
    const resFail = validateFormValues(TENORES_BAJOS_SCHEMA, sinCompromisoSinMotivo);
    assert.equal(resFail.valid, false);
    assert.ok(resFail.errors.justification);

    const sinCompromisoConMotivo = { ...baseValues, attendanceCommitment: "no", justification: "Turnos" };
    assert.equal(validateFormValues(TENORES_BAJOS_SCHEMA, sinCompromisoConMotivo).valid, true);
});

test("buildSubmissionPayload mapea columnas, booleanos y campos ocultos correctamente", () => {
    const payload = buildSubmissionPayload(TENORES_BAJOS_SCHEMA, {
        fullName: "  Carlos Ruiz ",
        email: "carlos@example.com",
        phone: "611222333",
        voiceType: "Bajo",
        choirExperience: "no",
        attendanceCommitment: "si",
        justification: "Texto que debe ignorarse al estar oculto",
        comments: "   ",
        dataProtection: true
    });

    assert.deepEqual(payload, {
        full_name: "Carlos Ruiz",
        email: "carlos@example.com",
        phone: "611222333",
        voice_type: "Bajo",
        previous_choir_experience: false,
        attendance_commitment: true,
        attendance_justification: null,
        comments: null,
        data_protection_accepted: true
    });
});

test("computeAgeAtDate calcula la edad exacta en la fecha de referencia", () => {
    assert.equal(computeAgeAtDate("2016-12-10", new Date(2026, 11, 10)), 10);
    assert.equal(computeAgeAtDate("2016-12-11", new Date(2026, 11, 10)), 9);
});

test("submitForm (Application) orquesta validación, gate, repositorio y cierre sin tocar BD real", async () => {
    const calls = [];
    const gatePort = {
        async verifyBeforeSubmit(slug) {
            calls.push(["verify", slug]);
            return true;
        },
        async completeSubmission(slug, thankYouUrl) {
            calls.push(["complete", slug, thankYouUrl]);
        }
    };
    const repositoryPort = {
        async insert(table, payload) {
            calls.push(["insert", table, payload]);
        }
    };

    const result = await submitForm({
        schema: TENORES_BAJOS_SCHEMA,
        values: {
            fullName: "Luis Gómez",
            email: "luis@example.com",
            phone: "622333444",
            voiceType: "Tenor",
            choirExperience: "si",
            attendanceCommitment: "no",
            justification: "Trabajo los martes",
            comments: "",
            dataProtection: true
        },
        gatePort,
        repositoryPort
    });

    assert.equal(result.ok, true);
    assert.equal(calls[0][0], "verify");
    assert.equal(calls[1][0], "insert");
    assert.equal(calls[1][1], "respuestas_tenores_bajos");
    assert.equal(calls[1][2].attendance_commitment, false);
    assert.equal(calls[1][2].attendance_justification, "Trabajo los martes");
    assert.deepEqual(calls[2], ["complete", "tenores_bajos", "thank-you.html"]);
});

test("submitForm detiene el envío si el gate devuelve false o falla la validación", async () => {
    let inserted = false;
    const repositoryPort = {
        async insert() {
            inserted = true;
        }
    };

    const badValidation = await submitForm({
        schema: TENORES_BAJOS_SCHEMA,
        values: { fullName: "Solo Nombre" },
        gatePort: { verifyBeforeSubmit: async () => true, completeSubmission: async () => {} },
        repositoryPort
    });
    assert.equal(badValidation.ok, false);
    assert.equal(badValidation.stage, "validation");
    assert.equal(inserted, false);

    const closedGate = await submitForm({
        schema: TENORES_BAJOS_SCHEMA,
        values: {
            fullName: "Luis Gómez",
            email: "luis@example.com",
            phone: "622333444",
            voiceType: "Tenor",
            choirExperience: "si",
            attendanceCommitment: "si",
            dataProtection: true
        },
        gatePort: { verifyBeforeSubmit: async () => false, completeSubmission: async () => {} },
        repositoryPort
    });
    assert.equal(closedGate.ok, false);
    assert.equal(closedGate.stage, "gate");
    assert.equal(inserted, false);
});

test("validateThankYouSchema valida título y mensaje/párrafos de confirmación", () => {
    assert.deepEqual(
        validateThankYouSchema({
            title: "¡Respuesta recibida!",
            message: "Gracias por participar."
        }),
        { valid: true, errors: [] }
    );

    assert.equal(validateThankYouSchema({ title: "" }).valid, false);
    assert.equal(validateThankYouSchema({ title: "OK" }).valid, false);
});

test("la pieza dni valida DNI/NIE obligatorio u opcional y normaliza en el payload", () => {
    const schema = {
        slug: "dni_test",
        table: "tabla_dni",
        pieces: [
            { type: PIECE_TYPES.DNI, name: "adultDni", column: "adult_dni", label: "DNI Adulto", required: true },
            { type: PIECE_TYPES.DNI, name: "childDni", column: "child_dni", label: "DNI Menor", required: false }
        ]
    };

    assert.deepEqual(validateFormSchema(schema), { valid: true, errors: [] });

    // Obligatorio vacío falla
    const missingAdult = validateFormValues(schema, { adultDni: "", childDni: "" });
    assert.equal(missingAdult.valid, false);
    assert.ok(missingAdult.errors.adultDni);

    // Adulto válido + menor vacío pasa
    const validOptionalEmpty = validateFormValues(schema, { adultDni: "12345678-z", childDni: "" });
    assert.equal(validOptionalEmpty.valid, true);

    // Menor con DNI inválido falla aunque sea opcional
    const invalidChild = validateFormValues(schema, { adultDni: "12345678Z", childDni: "12345678A" });
    assert.equal(invalidChild.valid, false);
    assert.ok(invalidChild.errors.childDni);

    // Pasaporte / documento equivalente válido se admite por defecto
    const passportValid = validateFormValues(schema, { adultDni: "AAA123456", childDni: "P9876543" });
    assert.equal(passportValid.valid, true);

    // Con strictDni: true se rechaza pasaporte y exige DNI/NIE español
    const strictSchema = {
        slug: "dni_strict",
        table: "tabla_dni",
        pieces: [{ type: PIECE_TYPES.DNI, name: "dni", label: "DNI", required: true, strictDni: true }]
    };
    assert.equal(validateFormValues(strictSchema, { dni: "AAA123456" }).valid, false);

    // Normalización en payload
    const payload = buildSubmissionPayload(schema, { adultDni: "12345678-z", childDni: " " });
    assert.deepEqual(payload, { adult_dni: "12345678Z", child_dni: null });
});
