import { supabaseAuth } from "../assets/lib/supabase-client.js";
import { escapeHtml, showStatus, clearStatus } from "../assets/lib/ui.js";

const els = {
    loginCard: document.getElementById("loginCard"),
    memberCard: document.getElementById("memberCard"),
    loginForm: document.getElementById("loginForm"),
    email: document.getElementById("email"),
    password: document.getElementById("password"),
    loginStatus: document.getElementById("loginStatus"),
    loginBtn: document.getElementById("loginBtn"),
    memberName: document.getElementById("memberName"),
    memberData: document.getElementById("memberData"),
    memberStatus: document.getElementById("memberStatus"),
    logoutBtn: document.getElementById("logoutBtn")
};

async function loadMember() {
    const { data: sessionData } = await supabaseAuth.auth.getSession();
    const session = sessionData?.session;
    if (!session) {
        showLogin();
        return;
    }

    const { data, error } = await supabaseAuth
        .from("v_miembros_completo")
        .select("username, full_name, email, phone, municipio, agrupacion_1, seccion_1, status")
        .maybeSingle();

    if (error) {
        showStatus(els.memberStatus, "No se pudo cargar tu ficha. Inténtalo de nuevo.");
    }

    const member = data || {};
    els.memberName.textContent = member.full_name ? `Hola, ${member.full_name}` : "Hola";
    els.memberData.innerHTML = [
        ["Usuario", member.username || "-"],
        ["Correo", member.email || session.user.email || "-"],
        ["Teléfono", member.phone || "-"],
        ["Municipio", member.municipio || "-"],
        ["Agrupación", member.agrupacion_1 || "-"],
        ["Sección", member.seccion_1 || "-"],
        ["Estado", member.status === "activo" ? "Activo" : member.status === "baja" ? "Baja" : "Pendiente de revisión"]
    ].map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("");

    els.loginCard.hidden = true;
    els.memberCard.hidden = false;
}

function showLogin() {
    els.memberCard.hidden = true;
    els.loginCard.hidden = false;
}

els.loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearStatus(els.loginStatus);

    const email = els.email.value.trim().toLowerCase();
    const password = els.password.value;

    if (!email || !password) {
        showStatus(els.loginStatus, "Escribe tu correo y tu contraseña.");
        return;
    }

    els.loginBtn.disabled = true;
    els.loginBtn.textContent = "Entrando…";

    try {
        const { error } = await supabaseAuth.auth.signInWithPassword({ email, password });
        if (error) {
            showStatus(els.loginStatus, "Correo o contraseña incorrectos.");
            return;
        }
        await loadMember();
    } catch {
        showStatus(els.loginStatus, "No se pudo conectar. Inténtalo de nuevo.");
    } finally {
        els.loginBtn.disabled = false;
        els.loginBtn.textContent = "Entrar";
    }
});

els.logoutBtn.addEventListener("click", async () => {
    await supabaseAuth.auth.signOut();
    els.password.value = "";
    showLogin();
});

supabaseAuth.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") showLogin();
});

loadMember();
