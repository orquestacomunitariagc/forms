import { supabasePublic } from "./supabase-client.js";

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
 * Alta estándar para producción: requiere que el usuario ya tenga sesión.
 */
export async function registerMember(codigo, datos) {
    const { data, error } = await supabasePublic.rpc("registrar_miembro", {
        p_codigo: String(codigo ?? "").trim(),
        p_datos: datos
    });
    if (error) throw new Error(error.message || "No se pudo completar el alta.");
    return data;
}
