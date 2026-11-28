import test from "node:test";
import assert from "node:assert/strict";

import {
    normalizeText,
    normalizeDni,
    validateDniNie,
    validateEmail,
    normalizePhone,
    validatePhone,
    validatePassword,
    validateUsername,
    validateBirthDate,
    validateConfirmEmail,
    validateConfirmPassword,
    validateIsla,
    validateRequired
} from "../../assets/lib/validation.js";

test("normalizeText recorta y colapsa espacios", () => {
    assert.equal(normalizeText("  Ana   María  "), "Ana María");
    assert.equal(normalizeText(null), "");
    assert.equal(normalizeText(undefined), "");
});

test("normalizeDni limpia separadores y pasa a mayúsculas", () => {
    assert.equal(normalizeDni(" 12.345.678-z "), "12345678Z");
    assert.equal(normalizeDni("x-1234567-l"), "X1234567L");
});

test("validateDniNie acepta DNI válido", () => {
    // 12345678Z es un DNI válido (12345678 % 23 = 14 -> Z)
    const result = validateDniNie("12345678Z");
    assert.equal(result.valid, true);
    assert.equal(result.value, "12345678Z");
});

test("validateDniNie acepta NIE válido y normaliza", () => {
    // X1234567L: se sustituye X por 0 -> 01234567 % 23 = 1 -> L
    const result = validateDniNie("x-1234567-l");
    assert.equal(result.valid, true);
    assert.equal(result.value, "X1234567L");
});

test("validateDniNie rechaza letra incorrecta", () => {
    const result = validateDniNie("12345678A");
    assert.equal(result.valid, false);
    assert.match(result.message, /letra/i);
});

test("validateDniNie rechaza formato inválido", () => {
    assert.equal(validateDniNie("1234").valid, false);
    assert.equal(validateDniNie("").valid, false);
});

test("validateEmail acepta y normaliza correos válidos", () => {
    const result = validateEmail("  Persona@Ejemplo.ES ");
    assert.equal(result.valid, true);
    assert.equal(result.value, "persona@ejemplo.es");
});

test("validateEmail rechaza correos inválidos", () => {
    for (const value of ["", "sin-arroba", "a@b", "a@b.c", "a b@c.es"]) {
        assert.equal(validateEmail(value).valid, false, `debería rechazar ${JSON.stringify(value)}`);
    }
});

test("validatePhone acepta móviles y fijos españoles", () => {
    assert.deepEqual(validatePhone("612 345 678"), { valid: true, value: "612345678" });
    assert.deepEqual(validatePhone("+34 928-123-456"), { valid: true, value: "928123456" });
});

test("validatePhone rechaza teléfonos no válidos", () => {
    for (const value of ["", "123456789", "61234567", "6123456789", "512345678"]) {
        assert.equal(validatePhone(value).valid, false, `debería rechazar ${JSON.stringify(value)}`);
    }
});

test("normalizePhone elimina prefijo +34 y separadores", () => {
    assert.equal(normalizePhone("+34 (612) 34-56-78"), "612345678");
});

test("validatePassword exige longitud, letra y número", () => {
    assert.equal(validatePassword("abc12345").valid, true);
    assert.equal(validatePassword("abc123").valid, false);
    assert.equal(validatePassword("12345678").valid, false);
    assert.equal(validatePassword("abcdefgh").valid, false);
});

test("validateUsername normaliza y valida el formato", () => {
    const ok = validateUsername("  Ana.GC_01 ");
    assert.equal(ok.valid, true);
    assert.equal(ok.value, "ana.gc_01");

    assert.equal(validateUsername("ab").valid, false);
    assert.equal(validateUsername(".inicio").valid, false);
    assert.equal(validateUsername("con espacio").valid, false);
    assert.equal(validateUsername("a".repeat(31)).valid, false);
});

test("validateBirthDate acepta fechas pasadas y calcula la edad", () => {
    const result = validateBirthDate("1990-05-15", { minAge: 0, maxAge: 120 });
    assert.equal(result.valid, true);
    assert.equal(result.value, "1990-05-15");
    assert.ok(result.age >= 35 && result.age <= 40);
});

test("validateBirthDate rechaza fechas futuras, imposibles o con formato raro", () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    const futureIso = future.toISOString().slice(0, 10);

    assert.equal(validateBirthDate(futureIso).valid, false);
    assert.equal(validateBirthDate("2026-02-31").valid, false);
    assert.equal(validateBirthDate("15/05/1990").valid, false);
    assert.equal(validateBirthDate("").valid, false);
});

test("validateBirthDate respeta los límites de edad", () => {
    assert.equal(validateBirthDate("2020-01-01", { minAge: 18, maxAge: 120 }).valid, false);
    assert.equal(validateBirthDate("1990-01-01", { minAge: 18, maxAge: 120 }).valid, true);
});

test("validateConfirmEmail compara sin distinguir mayúsculas ni espacios", () => {
    assert.equal(validateConfirmEmail("A@B.ES", " a@b.es ").valid, true);
    assert.equal(validateConfirmEmail("a@b.es", "c@b.es").valid, false);
    assert.equal(validateConfirmEmail("a@b.es", "").valid, false);
});

test("validateConfirmPassword exige coincidencia exacta", () => {
    assert.equal(validateConfirmPassword("Secreta1", "Secreta1").valid, true);
    assert.equal(validateConfirmPassword("Secreta1", "secreta1").valid, false);
    assert.equal(validateConfirmPassword("Secreta1", "").valid, false);
});

test("validateIsla exige un valor", () => {
    assert.equal(validateIsla("Gran Canaria").valid, true);
    assert.equal(validateIsla("   ").valid, false);
});

test("validateRequired devuelve valor normalizado o mensaje", () => {
    const ok = validateRequired("  Hola   mundo ", "Campo obligatorio");
    assert.equal(ok.valid, true);
    assert.equal(ok.value, "Hola mundo");

    const ko = validateRequired("", "Campo obligatorio");
    assert.equal(ko.valid, false);
    assert.equal(ko.message, "Campo obligatorio");
});
