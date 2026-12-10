import { supabasePublic, supabaseAuth } from "./supabase-client.js";

const MOTIVOS = {
    codigo_vacio: "Escribe el código de invitación.",
    no_encontrada: "El código de invitación no existe.",
    revocada: "Esta invitación ha sido revocada. Contacta con la administración.",
    usada: "Esta invitación ya se utilizó para completar un alta.",
    expirada: "Esta invitación ha caducado. Solicita una nueva a la administración."
};

export function inviteErrorMessage(motivo) {
    return MOTIVOS[motivo] || "El código de invitación no es válido.";
}

/**
 * Valida un código de invitación. Devuelve { valida, motivo?, invitacion? }.
 */
export async function validateInvite(codigo) {
    const { data, error } = await supabasePublic.rpc("validar_invitacion", {
        p_codigo: String(codigo ?? "").trim()
    });

    if (error) {
        throw new Error("No se pudo validar la invitación. Revisa tu conexión.");
    }

    return data || { valida: false, motivo: "no_encontrada" };
}

/**
 * Comprueba si un nombre de usuario está libre.
 */
export async function usernameAvailable(username) {
    const { data, error } = await supabasePublic.rpc("username_disponible", {
        p_username: String(username ?? "").trim()
    });
    if (error) throw error;
    return data === true;
}

/**
 * Alta local: crea el usuario de Auth ya confirmado y la ficha del miembro.
 * Solo está disponible en el proyecto DEV (función dev_registrar_miembro).
 */
export async function registerMemberLocal(codigo, datos) {
    const { data, error } = await supabasePublic.rpc("dev_registrar_miembro", {
        p_codigo: String(codigo ?? "").trim(),
        p_datos: datos
    });
    if (error) throw new Error(error.message || "No se pudo completar el alta.");
    return data;
}

/**
 * Crea la cuenta de Auth para el alta en producción.
 * Si la confirmación de correo está desactivada, devuelve sesión directamente.
 */
export async function signUpMember({ email, password, code, redirectTo }) {
    const { data, error } = await supabaseAuth.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: redirectTo,
            data: { invite_code: code }
        }
    });

    if (error) {
        throw new Error(authErrorMessage(error));
    }

    // Con la confirmación de correo activada, Supabase no revela si el correo
    // ya existe: devuelve un usuario sin identidades.
    const alreadyRegistered = Array.isArray(data.user?.identities)
        && data.user.identities.length === 0;

    return {
        hasSession: Boolean(data.session),
        alreadyRegistered
    };
}

/**
 * Inicia sesión con una cuenta ya creada (reanudar un alta a medias).
 */
export async function signInMember(email, password) {
    const { data, error } = await supabaseAuth.auth.signInWithPassword({ email, password });
    if (error) throw new Error(authErrorMessage(error));
    return data.session;
}

/**
 * Sesión actual del área de miembros (null si no hay).
 */
export async function getMemberSession() {
    const { data } = await supabaseAuth.auth.getSession();
    return data?.session ?? null;
}

/**
 * Alta estándar para producción: requiere que el usuario ya tenga sesión.
 */
export async function registerMember(codigo, datos) {
    const { data, error } = await supabaseAuth.rpc("registrar_miembro", {
        p_codigo: String(codigo ?? "").trim(),
        p_datos: datos
    });
    if (error) throw new Error(error.message || "No se pudo completar el alta.");
    return data;
}

function authErrorMessage(error) {
    const message = String(error?.message || "");

    if (/already registered/i.test(message)) {
        return "Ese correo ya tiene una cuenta. Inicia sesión o recupera la contraseña.";
    }
    if (/invalid login credentials/i.test(message)) {
        return "La contraseña no coincide con la cuenta existente.";
    }
    if (/password should be at least/i.test(message)) {
        return "La contraseña debe tener al menos 8 caracteres.";
    }
    if (/rate limit|too many requests/i.test(message)) {
        return "Se han hecho demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
    }
    return message || "No se pudo crear la cuenta de acceso.";
}
