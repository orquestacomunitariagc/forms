import { escapeHtml } from "./lib/ui.js";

/**
 * Gestión de invitaciones nominativas del alta de miembros.
 * Se inicializa desde admin.js una vez cargado el DOM.
 */
export function initInvitacionesAdmin(supabase) {
    const els = {
        form: document.getElementById("invitacionForm"),
        nombre: document.getElementById("invNombre"),
        apellidos: document.getElementById("invApellidos"),
        email: document.getElementById("invEmail"),
        telefono: document.getElementById("invTelefono"),
        fechaNacimiento: document.getElementById("invFechaNacimiento"),
        isla: document.getElementById("invIsla"),
        municipio: document.getElementById("invMunicipio"),
        agrupacion: document.getElementById("invAgrupacion"),
        seccion: document.getElementById("invSeccion"),
        dias: document.getElementById("invDias"),
        notas: document.getElementById("invNotas"),
        crearBtn: document.getElementById("invCrearBtn"),
        recargarBtn: document.getElementById("invRecargarBtn"),
        status: document.getElementById("invitacionStatus"),
        result: document.getElementById("invitacionResult"),
        url: document.getElementById("invitacionUrl"),
        copiarUrl: document.getElementById("invCopiarUrl"),
        abrirUrl: document.getElementById("invAbrirUrl"),
        body: document.getElementById("invitacionesBody"),
        footer: document.getElementById("invitacionesFooter")
    };

    if (!els.form || !els.body) return;

    let catalogos = [];

    function showStatus(message, type = "error") {
        if (!els.status) return;
        els.status.textContent = message;
        els.status.className = `status-message status-${type}`;
        els.status.hidden = !message;
    }

    function clearStatus() {
        if (!els.status) return;
        els.status.textContent = "";
        els.status.hidden = true;
    }

    function buildLink(codigo) {
        const url = new URL("registro/index.html", document.baseURI);
        url.searchParams.set("code", codigo);
        return url.toString();
    }

    function fillAgrupaciones() {
        if (!els.agrupacion) return;
        els.agrupacion.innerHTML = ['<option value="">Sin preasignar</option>']
            .concat(catalogos.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nombre)}</option>`))
            .join("");
    }

    function fillSecciones() {
        if (!els.seccion) return;
        const agrupacion = catalogos.find(a => a.id === els.agrupacion.value);
        if (!agrupacion) {
            els.seccion.innerHTML = '<option value="">Selecciona primero una agrupación</option>';
            els.seccion.disabled = true;
            return;
        }
        els.seccion.disabled = false;
        els.seccion.innerHTML = ['<option value="">Selecciona una sección</option>']
            .concat(agrupacion.secciones.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nombre)}</option>`))
            .join("");
    }

    async function loadCatalogos() {
        const { data, error } = await supabase.rpc("catalogos_publicos");
        if (error) {
            console.warn("No se pudieron cargar los catálogos:", error.message);
            return;
        }
        catalogos = Array.isArray(data?.agrupaciones) ? data.agrupaciones : [];
        fillAgrupaciones();
        fillSecciones();
    }

    function estadoBadge(estado) {
        const map = {
            pendiente: '<span class="badge badge-yes">Pendiente</span>',
            usada: '<span class="badge">Usada</span>',
            expirada: '<span class="badge badge-no">Expirada</span>',
            revocada: '<span class="badge badge-no">Revocada</span>'
        };
        return map[estado] || `<span class="badge">${escapeHtml(estado || "-")}</span>`;
    }

    async function loadInvitaciones() {
        if (!els.body) return;
        els.body.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 22px; color:#64748b;">Cargando invitaciones…</td></tr>';

        const { data, error } = await supabase
            .from("v_invitaciones_estado")
            .select("id, codigo, nombre, apellidos, email, agrupacion_id, seccion_id, estado, expira_en, usada_en, revocada_en, created_at")
            .order("created_at", { ascending: false })
            .limit(500);

        if (error) {
            els.body.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 22px; color:#b42318;">No se pudieron cargar las invitaciones: ${escapeHtml(error.message)}</td></tr>`;
            return;
        }

        const rows = data || [];
        if (rows.length === 0) {
            els.body.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 30px; color:#64748b;">Todavía no hay invitaciones. Crea la primera con el formulario de arriba.</td></tr>';
            if (els.footer) els.footer.textContent = "";
            return;
        }

        els.body.innerHTML = rows.map(row => {
            const persona = [row.nombre, row.apellidos].filter(Boolean).join(" ") || "-";
            const agrupacion = catalogos.find(a => a.id === row.agrupacion_id);
            const estado = row.estado || (row.revocada_en ? "revocada" : row.usada_en ? "usada" : "pendiente");
            const expira = row.expira_en ? new Date(row.expira_en).toLocaleDateString("es-ES") : "-";
            const puedeRevocar = estado === "pendiente";
            return `
                <tr data-id="${escapeHtml(row.id)}" data-codigo="${escapeHtml(row.codigo)}" data-estado="${escapeHtml(estado)}">
                    <td><code>${escapeHtml(row.codigo)}</code></td>
                    <td>${escapeHtml(persona)}</td>
                    <td>${escapeHtml(row.email || "-")}</td>
                    <td>${escapeHtml(agrupacion?.nombre || "-")}</td>
                    <td>${estadoBadge(estado)}</td>
                    <td>${escapeHtml(expira)}</td>
                    <td style="white-space:nowrap;">
                        <button type="button" class="btn btn-secondary inv-copy" style="padding: 5px 10px; font-size: 0.8rem;">Copiar enlace</button>
                        ${puedeRevocar ? '<button type="button" class="btn inv-revoke" style="padding: 5px 10px; font-size: 0.8rem; background:#fdeceb; color:#b42318;">Revocar</button>' : ""}
                    </td>
                </tr>`;
        }).join("");

        if (els.footer) {
            els.footer.textContent = `${rows.length} invitación(es).`;
        }
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            const area = document.createElement("textarea");
            area.value = text;
            area.style.position = "fixed";
            area.style.opacity = "0";
            document.body.appendChild(area);
            area.select();
            const ok = document.execCommand("copy");
            area.remove();
            return ok;
        }
    }

    if (els.agrupacion) {
        els.agrupacion.addEventListener("change", fillSecciones);
    }

    els.form.addEventListener("submit", async event => {
        event.preventDefault();
        clearStatus();

        const agrupacionId = els.agrupacion?.value || "";
        const seccionId = els.seccion?.value || "";
        if (agrupacionId && !seccionId) {
            showStatus("Selecciona una sección para la agrupación indicada.");
            return;
        }

        const dias = Math.min(Math.max(Number(els.dias?.value || 30), 1), 365);
        const { data: userData } = await supabase.auth.getUser();

        const payload = {
            nombre: els.nombre?.value.trim() || null,
            apellidos: els.apellidos?.value.trim() || null,
            email: els.email?.value.trim().toLowerCase() || null,
            telefono: els.telefono?.value.trim() || null,
            fecha_nacimiento: els.fechaNacimiento?.value || null,
            isla: els.isla?.value.trim() || null,
            municipio: els.municipio?.value.trim() || null,
            agrupacion_id: agrupacionId || null,
            seccion_id: seccionId || null,
            notas: els.notas?.value.trim() || null,
            expira_en: new Date(Date.now() + dias * 86400000).toISOString(),
            creada_por: userData?.user?.id || null
        };

        if (els.crearBtn) {
            els.crearBtn.disabled = true;
            els.crearBtn.textContent = "Creando…";
        }

        try {
            const { data, error } = await supabase
                .from("invitaciones_registro")
                .insert(payload)
                .select("id, codigo")
                .single();

            if (error) throw error;

            const link = buildLink(data.codigo);
            if (els.url) els.url.value = link;
            if (els.abrirUrl) els.abrirUrl.href = link;
            if (els.result) els.result.hidden = false;
            showStatus(`Invitación creada: ${data.codigo}`, "success");
            els.form.reset();
            fillSecciones();
            await loadInvitaciones();
        } catch (error) {
            showStatus(error.message || "No se pudo crear la invitación.");
        } finally {
            if (els.crearBtn) {
                els.crearBtn.disabled = false;
                els.crearBtn.textContent = "Crear invitación";
            }
        }
    });

    if (els.recargarBtn) {
        els.recargarBtn.addEventListener("click", () => loadInvitaciones());
    }

    if (els.copiarUrl) {
        els.copiarUrl.addEventListener("click", async () => {
            if (!els.url?.value) return;
            const ok = await copyText(els.url.value);
            showStatus(ok ? "Enlace copiado al portapapeles." : "No se pudo copiar el enlace.", ok ? "success" : "error");
        });
    }

    els.body.addEventListener("click", async event => {
        const row = event.target.closest("tr[data-id]");
        if (!row) return;

        if (event.target.closest(".inv-copy")) {
            const link = buildLink(row.dataset.codigo);
            const ok = await copyText(link);
            showStatus(ok ? "Enlace copiado al portapapeles." : "No se pudo copiar el enlace.", ok ? "success" : "error");
            return;
        }

        if (event.target.closest(".inv-revoke")) {
            if (!confirm(`¿Revocar la invitación ${row.dataset.codigo}? Dejará de funcionar.`)) return;
            event.target.disabled = true;
            const { error } = await supabase
                .from("invitaciones_registro")
                .update({ revocada_en: new Date().toISOString() })
                .eq("id", row.dataset.id);
            if (error) {
                showStatus("No se pudo revocar: " + error.message);
            } else {
                showStatus("Invitación revocada.", "success");
                await loadInvitaciones();
            }
        }
    });

    window.__ocgcRefreshInvitaciones = async () => {
        await loadCatalogos();
        await loadInvitaciones();
    };

    loadCatalogos();
}
