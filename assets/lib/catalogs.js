import { supabasePublic } from "./supabase-client.js";

/**
 * Carga el catálogo público de agrupaciones con sus secciones.
 * Devuelve [{ id, nombre, slug, secciones: [{ id, nombre }] }].
 */
export async function loadCatalogos() {
    const { data, error } = await supabasePublic.rpc("catalogos_publicos");
    if (error) throw error;

    const agrupaciones = Array.isArray(data?.agrupaciones) ? data.agrupaciones : [];
    return agrupaciones
        .map(agrupacion => ({
            id: String(agrupacion.id),
            nombre: String(agrupacion.nombre || ""),
            slug: String(agrupacion.slug || ""),
            secciones: (Array.isArray(agrupacion.secciones) ? agrupacion.secciones : [])
                .map(seccion => ({ id: String(seccion.id), nombre: String(seccion.nombre || "") }))
        }))
        .filter(agrupacion => agrupacion.id && agrupacion.nombre);
}

export function findAgrupacion(catalogos, id) {
    return catalogos.find(agrupacion => agrupacion.id === String(id)) || null;
}

export function findSeccion(agrupacion, id) {
    if (!agrupacion) return null;
    return agrupacion.secciones.find(seccion => seccion.id === String(id)) || null;
}
