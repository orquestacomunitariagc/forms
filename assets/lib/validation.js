const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

export const ISLAS_CANARIAS = [
    "El Hierro",
    "Fuerteventura",
    "Gran Canaria",
    "La Gomera",
    "La Palma",
    "Lanzarote",
    "Tenerife",
    "Otra"
];

export function normalizeText(value) {
    return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeDni(value) {
    return String(value ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function validateDniNie(value) {
    const dni = normalizeDni(value);
    if (!/^[0-9XYZ][0-9]{7}[A-Z]$/.test(dni)) {
        return { valid: false, message: "El DNI/NIE debe tener 8 números y una letra (o X/Y/Z + 7 números + letra)." };
    }

    const body = dni.slice(0, -1);
    const letter = dni.slice(-1);
    const numeric = body
        .replace(/^X/, "0")
        .replace(/^Y/, "1")
        .replace(/^Z/, "2");

    const expected = DNI_LETTERS[Number(numeric) % 23];
    if (letter !== expected) {
        return { valid: false, message: "La letra del DNI/NIE no es correcta." };
    }

    return { valid: true, value: dni };
}

/**
 * Valida DNI, NIE o documento equivalente (pasaporte / tarjeta de identidad extranjera).
 * - Si tiene estructura de DNI (8 dígitos + letra) o NIE (X/Y/Z + 7 dígitos + letra),
 *   exige que la letra de control sea correcta.
 * - En otro caso, admite documentos alfanuméricos válidos (5-20 caracteres con al menos
 *   un dígito, sin caracteres especiales).
 */
export function validateIdentityDocument(value) {
    const doc = normalizeDni(value);
    if (!doc) {
        return { valid: false, message: "Introduce un DNI, NIE o documento equivalente." };
    }

    if (/^[0-9]{8}[A-Z]$/.test(doc) || /^[XYZ][0-9]{7}[A-Z]$/.test(doc)) {
        return validateDniNie(doc);
    }

    if (/^[A-Z0-9]{5,20}$/.test(doc) && /[0-9]/.test(doc)) {
        return { valid: true, value: doc };
    }

    return {
        valid: false,
        message: "Introduce un DNI/NIE válido o un pasaporte/documento equivalente (5-20 caracteres alfanuméricos)."
    };
}

export function validateEmail(value) {
    const email = String(value ?? "").trim().toLowerCase();
    const ok = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(email);
    return ok
        ? { valid: true, value: email }
        : { valid: false, message: "Introduce un correo electrónico válido." };
}

export function normalizePhone(value) {
    return String(value ?? "").replace(/[\s().-]/g, "").replace(/^\+34/, "");
}

export function validatePhone(value) {
    const phone = normalizePhone(value);
    if (!/^[6789][0-9]{8}$/.test(phone)) {
        return { valid: false, message: "Introduce un teléfono español de 9 dígitos." };
    }
    return { valid: true, value: phone };
}

export function validatePassword(value) {
    const password = String(value ?? "");
    if (password.length < 8) {
        return { valid: false, message: "La contraseña debe tener al menos 8 caracteres." };
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return { valid: false, message: "La contraseña debe incluir al menos una letra y un número." };
    }
    return { valid: true, value: password };
}

export function validateUsername(value) {
    const username = String(value ?? "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) {
        return {
            valid: false,
            message: "El usuario debe tener entre 3 y 30 caracteres: letras minúsculas, números, punto, guion o guion bajo, y empezar por letra o número."
        };
    }
    return { valid: true, value: username };
}

export function validateBirthDate(value, { minAge = 0, maxAge = 120 } = {}) {
    const raw = String(value ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return { valid: false, message: "Introduce una fecha de nacimiento válida." };
    }

    // Validar componentes en UTC para no depender de la zona horaria local.
    const [year, month, day] = raw.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return { valid: false, message: "La fecha de nacimiento no existe." };
    }

    const today = new Date();
    const todayParts = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
    const [todayYear, todayMonth, todayDay] = todayParts;

    const isFuture =
        year > todayYear ||
        (year === todayYear && month > todayMonth) ||
        (year === todayYear && month === todayMonth && day > todayDay);
    if (isFuture) {
        return { valid: false, message: "La fecha de nacimiento no puede estar en el futuro." };
    }

    let age = todayYear - year;
    const monthDiff = todayMonth - month;
    if (monthDiff < 0 || (monthDiff === 0 && todayDay < day)) {
        age -= 1;
    }

    if (age < minAge || age > maxAge) {
        return { valid: false, message: "La edad indicada no es válida." };
    }

    return { valid: true, value: raw, age };
}

export function validateConfirmEmail(email, confirmEmail) {
    const a = String(email ?? "").trim().toLowerCase();
    const b = String(confirmEmail ?? "").trim().toLowerCase();
    if (!b) return { valid: false, message: "Repite el correo electrónico." };
    if (a !== b) return { valid: false, message: "Los correos electrónicos no coinciden." };
    return { valid: true };
}

export function validateConfirmPassword(password, confirmPassword) {
    if (!confirmPassword) {
        return { valid: false, message: "Repite la contraseña." };
    }
    if (password !== confirmPassword) {
        return { valid: false, message: "Las contraseñas no coinciden." };
    }
    return { valid: true };
}

export function validateIsla(value) {
    const isla = normalizeText(value);
    return isla ? { valid: true, value: isla } : { valid: false, message: "Selecciona una isla." };
}

export function validateRequired(value, message) {
    const text = normalizeText(value);
    return text ? { valid: true, value: text } : { valid: false, message };
}
