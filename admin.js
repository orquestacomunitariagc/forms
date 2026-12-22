import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0?bundle";
import { getSupabaseConfig, supabaseConfig, isLocalEnvironment } from "./assets/supabase-config.js";
import { PROGRAM_CONFIG } from "./assets/config.js";
import { 
    FORMS_REGISTRY,
    getFormTarget,
    fetchAllFormSettings, 
    setFormPublished,
    setFormAccessType,
    setFormDbTarget,
    setFormSchedule,
    fetchTokensForForm,
    createFormToken,
    toggleTokenActive,
    deleteFormToken,
    checkDatabaseAvailability
} from "./assets/forms-registry.js?v=5";
import {
    localInputToIso,
    isoToLocalInput,
    formatScheduleDateTime,
    getFormScheduleState
} from "./assets/lib/schedule.js";
import {
    parseEmailList,
    normalizeExportFormats,
    resolveExportTargetMeta
} from "./assets/lib/scheduled-exports.js";
import { initInvitacionesAdmin } from "./assets/admin-invitaciones.js?v=1";

const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey);
const localServerCfg = getSupabaseConfig("local");
const hasSeparateLocalDb = localServerCfg.url !== supabaseConfig.url;
const supabaseLocal = hasSeparateLocalDb
    ? createClient(localServerCfg.url, localServerCfg.anonKey, { auth: { storageKey: "ocgc-admin-local-auth" } })
    : supabase;

function adminClientForSlug(slug) {
    const target = formSettingsMap[slug]?.db_target || getFormTarget(slug);
    return target === "local" ? supabaseLocal : supabase;
}

// DOM Elements
const loginSection = document.getElementById('login-section');
const dashboardSection = document.getElementById('dashboard-section');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const responsesBody = document.getElementById('responsesBody');
const totalCount = document.getElementById('total-count');
const filteredCountLabel = document.getElementById('filtered-count-label');
const exportBtn = document.getElementById('exportBtn');
const exportExcelBtn = document.getElementById('exportExcelBtn');
const exportPdfBtn = document.getElementById('exportPdfBtn');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const activeSectionTitle = document.getElementById('activeSectionTitle');
const envBadge = document.getElementById('envBadge');
const localServerAuthAlert = document.getElementById('localServerAuthAlert');
const localServerAuthMsg = document.getElementById('localServerAuthMsg');
const btnReloginLocal = document.getElementById('btnReloginLocal');
const cloudFallbackAlert = document.getElementById('cloudFallbackAlert');
const cloudFallbackMsg = document.getElementById('cloudFallbackMsg');

// Main Navigation
const navButtons = {
    forms: document.getElementById('navFormsControlBtn'),
    participation: document.getElementById('navParticipationBtn'),
    afternoon: document.getElementById('navAfternoonBtn'),
    children: document.getElementById('navChildrenChoirBtn'),
    tenoresBajos: document.getElementById('navTenoresBajosBtn'),
    censo: document.getElementById('navMembersCensoBtn'),
    invitaciones: document.getElementById('navInvitacionesBtn'),
    scheduledExports: document.getElementById('navScheduledExportsBtn')
};

const navSections = {
    forms: document.getElementById('section-forms-control'),
    participation: document.getElementById('section-participation'),
    afternoon: document.getElementById('section-afternoon'),
    children: document.getElementById('section-children') || document.getElementById('section-children-choir'),
    tenoresBajos: document.getElementById('section-tenores-bajos'),
    censo: document.getElementById('section-members-censo'),
    invitaciones: document.getElementById('section-invitaciones'),
    scheduledExports: document.getElementById('section-scheduled-exports')
};

const subnavParticipation = document.getElementById('subnav-participation');
let currentSection = 'forms';

// Dynamic Admin Tabs for new/modular forms registered in FORMS_REGISTRY
const DEDICATED_ADMIN_SLUGS = new Set([
    'asistencia',
    'ensayos_tarde',
    'coro_infantil',
    'tenores_bajos',
    'registro'
]);
const PURGEABLE_ADMIN_SLUGS = new Set(['registro_coro_infantil']);
const mainNavEl = document.querySelector('.main-nav');
const dynamicFormSectionsRoot = document.getElementById('dynamic-form-sections');
const dynamicFormsMeta = FORMS_REGISTRY.filter(f => !DEDICATED_ADMIN_SLUGS.has(f.slug) && f.table);
const dynamicFormsState = {}; // { [slug]: { data, displayed, searchEl, tableHeadEl, tableBodyEl, footerEl } }

function ensureDynamicFormTabs() {
    if (!mainNavEl || !dynamicFormSectionsRoot) return;

    dynamicFormsMeta.forEach(form => {
        const key = `dyn:${form.slug}`;
        if (navButtons[key]) return;

        const btn = document.createElement('button');
        btn.id = `navDyn_${form.slug}`;
        btn.className = 'nav-btn';
        btn.type = 'button';
        btn.textContent = `${form.icon || '📋'} ${form.title}`;
        btn.addEventListener('click', () => setSection(key));
        mainNavEl.appendChild(btn);
        navButtons[key] = btn;

        const section = document.createElement('div');
        section.id = `section-dyn-${form.slug}`;
        section.className = 'hidden';
        section.innerHTML = `
            <div class="toolbar">
                <div class="field" style="flex: 2; min-width: 240px;">
                    <label for="dynSearch_${escapeHtml(form.slug)}">Buscar en ${escapeHtml(form.title)}</label>
                    <input type="search" id="dynSearch_${escapeHtml(form.slug)}" placeholder="Buscar por nombre, correo, teléfono o cualquier campo…">
                </div>
                <div>
                    <button type="button" id="dynClear_${escapeHtml(form.slug)}" class="btn btn-secondary">Limpiar filtros</button>
                </div>
                ${PURGEABLE_ADMIN_SLUGS.has(form.slug) ? `
                <div>
                    <button type="button" id="dynExportPurge_${escapeHtml(form.slug)}" class="btn" style="background-color: #b45309; color: white;">
                        📥 Exportar CSV (BD) y purgar
                    </button>
                </div>` : ''}
            </div>
            <div class="table-responsive">
                <table>
                    <thead id="dynHead_${escapeHtml(form.slug)}"></thead>
                    <tbody id="dynBody_${escapeHtml(form.slug)}"></tbody>
                </table>
                <div class="table-footer" id="dynFooter_${escapeHtml(form.slug)}"></div>
            </div>
        `;
        dynamicFormSectionsRoot.appendChild(section);
        navSections[key] = section;

        const searchEl = document.getElementById(`dynSearch_${form.slug}`);
        const clearEl = document.getElementById(`dynClear_${form.slug}`);

        dynamicFormsState[form.slug] = {
            form,
            data: [],
            displayed: [],
            searchEl,
            tableHeadEl: document.getElementById(`dynHead_${form.slug}`),
            tableBodyEl: document.getElementById(`dynBody_${form.slug}`),
            footerEl: document.getElementById(`dynFooter_${form.slug}`)
        };

        searchEl?.addEventListener('input', () => applyDynamicFormFilters(form.slug));
        clearEl?.addEventListener('click', () => {
            if (searchEl) searchEl.value = '';
            applyDynamicFormFilters(form.slug);
        });
        document.getElementById(`dynExportPurge_${form.slug}`)?.addEventListener('click', () => {
            exportAndPurgeDynamicFormCsv(form.slug);
        });

        dynamicFormsState[form.slug].tableBodyEl?.addEventListener('click', (e) => {
            const btnDetail = e.target.closest('.btn-dyn-detail');
            if (btnDetail) {
                openDynamicFormDetail(form.slug, btnDetail.dataset.id);
                return;
            }
            const tr = e.target.closest('tr[data-id]');
            if (tr) openDynamicFormDetail(form.slug, tr.dataset.id);
        });
    });
}

ensureDynamicFormTabs();

// Forms Control
const formsControlGrid = document.getElementById('formsControlGrid');
let formSettingsMap = {};
let localDbAvailable = true;
let scheduledExportsData = [];
let cloudFallbackCounts = {};
let groupTokensMap = {};

// Participation Sub-views
const partViewButtons = {
    table: document.getElementById('viewTableBtn'),
    members: document.getElementById('viewMembersBtn'),
    sections: document.getElementById('viewSectionsBtn')
};
const partViewContainers = {
    table: document.getElementById('view-table'),
    members: document.getElementById('view-members'),
    sections: document.getElementById('view-sections'),
    afternoon: document.getElementById('view-afternoon')
};
let currentPartView = 'table';
const datesCache = { orquesta: null, coro: null };

// Filters Participation
const filters = {
    grupo: document.getElementById('filterGrupo'),
    instrument: document.getElementById('filterInstrument'),
    concertAvailability: document.getElementById('filterConcerts'),
    rehearsalCommitment: document.getElementById('filterRehearsals')
};

// Children Choir DOM & State
const childSearchInput = document.getElementById('childSearchInput');
const childFilters = {
    slot: document.getElementById('filterSlot'),
    rehearsal: document.getElementById('filterRehearsal'),
    experience: document.getElementById('filterExperience')
};
const clearChildFiltersBtn = document.getElementById('clearChildFiltersBtn');
const childrenBody = document.getElementById('childrenBody');
const childrenFooter = document.getElementById('childrenFooter');
const detailModal = document.getElementById('detailModal');
const detailBody = document.getElementById('detailBody');
const detailClose = document.getElementById('detailClose');

let allData = [];
let displayedData = [];
let afternoonData = [];
let childrenData = [];
let displayedChildrenData = [];

// Tenores y Bajos DOM & State
const tenoresSearchInput = document.getElementById('tenoresSearchInput');
const tbFilters = {
    voice: document.getElementById('filterTbVoice'),
    experience: document.getElementById('filterTbExperience'),
    commitment: document.getElementById('filterTbCommitment')
};
const clearTbFiltersBtn = document.getElementById('clearTbFiltersBtn');
const tenoresBajosBody = document.getElementById('tenoresBajosBody');
const tenoresBajosFooter = document.getElementById('tenoresBajosFooter');

let tenoresBajosData = [];
let displayedTenoresBajosData = [];

// Censo de Miembros (miembros_ocgc) DOM & State
const censoSearchInput = document.getElementById('censoSearchInput');
const censoFilterAgrupacion = document.getElementById('censoFilterAgrupacion');
const censoBody = document.getElementById('censoBody');
const censoFooter = document.getElementById('censoFooter');

let censoData = [];
let displayedCensoData = [];

// Tokens Modal DOM & State
const tokensModal = document.getElementById('tokensModal');
const tokensModalTitle = document.getElementById('tokensModalTitle');
const tokensModalClose = document.getElementById('tokensModalClose');
const blockGroupTokens = document.getElementById('blockGroupTokens');
const blockNominalTokens = document.getElementById('blockNominalTokens');
const blockPublicNotice = document.getElementById('blockPublicNotice');
const groupTokenBadge = document.getElementById('groupTokenBadge');
const groupTokenActiveBox = document.getElementById('groupTokenActiveBox');
const groupTokenEmptyBox = document.getElementById('groupTokenEmptyBox');
const groupTokenUrlInput = document.getElementById('groupTokenUrlInput');
const groupTokenUsageCount = document.getElementById('groupTokenUsageCount');
const btnCopyGroupToken = document.getElementById('btnCopyGroupToken');
const btnToggleGroupToken = document.getElementById('btnToggleGroupToken');
const btnRegenerateGroupToken = document.getElementById('btnRegenerateGroupToken');
const btnCreateGroupToken = document.getElementById('btnCreateGroupToken');
const createNominalTokenForm = document.getElementById('createNominalTokenForm');
const nominalRecipientInput = document.getElementById('nominalRecipientInput');
const nominalDescInput = document.getElementById('nominalDescInput');
const nominalTokensBody = document.getElementById('nominalTokensBody');

let activeTokensSlug = null;
let currentModalTokens = [];

// Aviso de entorno local: la autenticación es siempre real.
function showDevHint() {
    const hint = document.getElementById('devHint');
    if (hint && isLocalEnvironment) {
        hint.textContent = 'Entorno DEV. Inicia sesión con una cuenta dada de alta en admin_users.';
        hint.style.display = 'block';
    }
}

function renderEnvBadge() {
    if (!envBadge) return;
    const isDevActive = isLocalEnvironment && !supabaseConfig.url.includes("rgnaqwcgufooizjvrhaw");
    if (isDevActive) {
        envBadge.className = 'badge';
        envBadge.style.cssText = 'background: #fff3cd; color: #856404; border: 1px solid #ffeeba; font-size: 0.78rem; padding: 4px 10px; font-weight: 600; border-radius: 20px;';
        envBadge.textContent = '🛠️ BD: Desarrollo';
    } else if (isLocalEnvironment) {
        envBadge.className = 'badge';
        envBadge.style.cssText = 'background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; font-size: 0.78rem; padding: 4px 10px; font-weight: 600; border-radius: 20px;';
        envBadge.textContent = '⚠️ Local (Producción)';
    } else {
        envBadge.className = 'badge';
        envBadge.style.cssText = 'background: #e8f5e9; color: #2e7d32; border: 1px solid #c8e6c9; font-size: 0.78rem; padding: 4px 10px; font-weight: 600; border-radius: 20px;';
        envBadge.textContent = '🌐 Producción';
    }
}

function showDashboard() {
    loginSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    renderEnvBadge();
}

function showLogin() {
    loginSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
}

async function checkAdminRole() {
    const { data, error } = await supabase.rpc('es_admin');
    if (error) {
        console.warn('No se pudo comprobar el rol de administrador:', error.message);
        return false;
    }
    return data === true;
}

async function checkLocalAdminStatus() {
    if (!hasSeparateLocalDb || !localServerAuthAlert || !localServerAuthMsg) {
        localDbAvailable = true;
        return true;
    }
    const dbHealth = await checkDatabaseAvailability('local', { force: true });
    if (!dbHealth.available) {
        localDbAvailable = false;
        localServerAuthMsg.textContent = '⚠️ El servidor propio (Local) no está disponible o no responde en este momento. Los formularios configurados en Local están bloqueados para los usuarios y no se pueden cambiar nuevos formularios a Local hasta que vuelva a estar en línea.';
        localServerAuthAlert.classList.remove('hidden');
        return false;
    }
    localDbAvailable = true;
    try {
        const { data: { session } } = await supabaseLocal.auth.getSession();
        if (!session) {
            localServerAuthMsg.textContent = '⚠️ Sesión no iniciada en el servidor local. Cierra sesión y vuelve a entrar para gestionar enlaces o respuestas del servidor local.';
            localServerAuthAlert.classList.remove('hidden');
            return false;
        }
        const { data: isLocalAdmin, error } = await supabaseLocal.rpc('es_admin');
        if (error || isLocalAdmin !== true) {
            localServerAuthMsg.textContent = '⚠️ Tu cuenta no tiene sesión de administrador activa en el servidor local (verifica que existe en Authentication → Users y en admin_users del servidor).';
            localServerAuthAlert.classList.remove('hidden');
            return false;
        }
        localServerAuthAlert.classList.add('hidden');
        return true;
    } catch (err) {
        localDbAvailable = false;
        localServerAuthMsg.textContent = '⚠️ No se pudo conectar con el servidor local para verificar permisos de administrador.';
        localServerAuthAlert.classList.remove('hidden');
        return false;
    }
}

if (btnReloginLocal) {
    btnReloginLocal.addEventListener('click', () => {
        supabase.auth.signOut();
        if (hasSeparateLocalDb) supabaseLocal.auth.signOut().catch(() => {});
    });
}

async function handleSession(session) {
    if (!session) {
        showLogin();
        return;
    }

    const isAdmin = await checkAdminRole();
    if (!isAdmin) {
        await supabase.auth.signOut();
        if (loginError) {
            loginError.textContent = 'Esta cuenta no tiene permisos de administración.';
            loginError.style.display = 'block';
        }
        showLogin();
        return;
    }

    showDashboard();
    loadData();
}

function checkSession() {
    supabase.auth.getSession().then(({ data: { session } }) => {
        handleSession(session);
    });
}

supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session) {
        handleSession(session);
    } else if (event === 'SIGNED_OUT') {
        showLogin();
        allData = [];
        afternoonData = [];
        childrenData = [];
        tenoresBajosData = [];
        displayedTenoresBajosData = [];
        censoData = [];
    }
});

checkSession();
showDevHint();

// Login Handler
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.style.display = 'none';
    const email = document.getElementById('email').value.trim().toLowerCase();
    const password = document.getElementById('password').value;

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
        loginError.textContent = "Error: Credenciales incorrectas o usuario no encontrado.";
        loginError.style.display = 'block';
        return;
    }

    // Iniciar sesión también en el servidor local solo si está disponible (sin bloquear Cloud)
    if (hasSeparateLocalDb) {
        try {
            const dbHealth = await checkDatabaseAvailability('local', { timeoutMs: 5000, force: true });
            if (dbHealth.available) {
                const { error: localErr } = await supabaseLocal.auth.signInWithPassword({ email, password });
                if (localErr) {
                    console.warn("No se pudo iniciar sesión en el servidor local:", localErr.message);
                }
            }
        } catch (localLoginErr) {
            console.warn("Servidor local inaccesible durante el inicio de sesión:", localLoginErr);
        }
    }
});

logoutBtn.addEventListener('click', () => {
    supabase.auth.signOut();
    if (hasSeparateLocalDb) supabaseLocal.auth.signOut().catch(() => {});
});

function isFormTargetUnavailable(slug) {
    const target = formSettingsMap[slug]?.db_target || getFormTarget(slug);
    return target === 'local' && hasSeparateLocalDb && !localDbAvailable;
}

// Load Data
async function loadData() {
    try {
        // 1. Cargar configuración de formularios (Cloud es el catálogo maestro)
        try {
            formSettingsMap = await fetchAllFormSettings(supabase);
        } catch (fErr) {
            console.warn("No se pudieron cargar form_settings:", fErr);
            formSettingsMap = {};
        }

        // Solo comprobar el servidor local si algún formulario apunta a él
        const usesLocalForms = FORMS_REGISTRY.some(f => (formSettingsMap[f.slug]?.db_target || getFormTarget(f.slug)) === 'local');
        if (hasSeparateLocalDb && usesLocalForms) {
            await checkLocalAdminStatus();
        } else if (localServerAuthAlert) {
            localServerAuthAlert.classList.add('hidden');
        }

        // Si hay servidor local disponible y hay formularios apuntando a él,
        // asegurar que su published/access_type/horario estén sincronizados.
        if (hasSeparateLocalDb && usesLocalForms && localDbAvailable) {
            try {
                const { data: localSettings } = await supabaseLocal
                    .from('form_settings')
                    .select('slug, published, access_type, open_at, close_at');
                const localMap = Object.fromEntries((localSettings || []).map(r => [r.slug, r]));
                for (const form of FORMS_REGISTRY) {
                    const cloudRow = formSettingsMap[form.slug];
                    if (cloudRow?.db_target === 'local') {
                        const locRow = localMap[form.slug];
                        const sameSchedule = (locRow?.open_at || null) === (cloudRow.open_at || null)
                            && (locRow?.close_at || null) === (cloudRow.close_at || null);
                        if (!locRow || Boolean(locRow.published) !== Boolean(cloudRow.published) || locRow.access_type !== cloudRow.access_type || !sameSchedule) {
                            await syncFormSettingsToLocal(form.slug);
                        }
                    }
                }
            } catch (syncErr) {
                console.warn("No se pudo comprobar sincronización de form_settings en servidor local:", syncErr);
            }
        }

        // 2. Cargar respuestas de asistencia
        if (isFormTargetUnavailable("asistencia")) {
            allData = [];
        } else {
            try {
                const { data, error } = await adminClientForSlug("asistencia")
                    .from("respuestas_asistencia")
                    .select("*")
                    .order("created_at", { ascending: false });

                if (error) throw error;
                allData = data || [];
            } catch (asistErr) {
                console.warn("No se pudieron cargar las respuestas de asistencia:", asistErr);
                allData = [];
            }
        }

        // 3. Cargar respuestas de ensayos de tarde
        try {
            const { data: afternoon, error: afternoonError } = await supabase
                .from("respuestas_ensayos_tarde")
                .select("*")
                .order("created_at", { ascending: false });
            if (afternoonError) throw afternoonError;
            afternoonData = afternoon || [];
        } catch (afternoonErr) {
            console.warn("No se pudieron cargar las respuestas de ensayos de tarde:", afternoonErr);
            afternoonData = [];
        }

        // 4. Cargar inscripciones de coro infantil
        if (isFormTargetUnavailable("coro_infantil")) {
            childrenData = [];
            displayedChildrenData = [];
        } else {
            try {
                const { data: kids, error: kidsError } = await adminClientForSlug("coro_infantil")
                    .from("inscripciones_coro_infantil")
                    .select("*")
                    .order("created_at", { ascending: false });
                if (kidsError) throw kidsError;
                childrenData = kids || [];
                displayedChildrenData = [...childrenData];
            } catch (kidsErr) {
                console.warn("No se pudieron cargar las inscripciones de coro infantil:", kidsErr);
                childrenData = [];
                displayedChildrenData = [];
            }
        }

        // 4b. Cargar inscripciones de Tenores y Bajos
        if (isFormTargetUnavailable("tenores_bajos")) {
            tenoresBajosData = [];
            displayedTenoresBajosData = [];
        } else {
            try {
                const { data: tbRows, error: tbError } = await adminClientForSlug("tenores_bajos")
                    .from("respuestas_tenores_bajos")
                    .select("*")
                    .order("created_at", { ascending: false });
                if (tbError) throw tbError;
                tenoresBajosData = tbRows || [];
                displayedTenoresBajosData = [...tenoresBajosData];
            } catch (tbErr) {
                console.warn("No se pudieron cargar las inscripciones de Tenores y Bajos:", tbErr);
                tenoresBajosData = [];
                displayedTenoresBajosData = [];
            }
        }

        // 4c. Cargar respuestas de formularios dinámicos (FORMS_REGISTRY sin pestaña fija)
        await Promise.all(dynamicFormsMeta.map(async (form) => {
            const state = dynamicFormsState[form.slug];
            if (!state) return;
            if (isFormTargetUnavailable(form.slug)) {
                state.data = [];
                state.displayed = [];
                return;
            }
            try {
                const { data: dynRows, error: dynErr } = await adminClientForSlug(form.slug)
                    .from(form.table)
                    .select("*")
                    .order("created_at", { ascending: false });
                if (dynErr) throw dynErr;
                state.data = dynRows || [];
                state.displayed = [...state.data];
            } catch (err) {
                console.warn(`No se pudieron cargar las respuestas de ${form.slug}:`, err);
                state.data = [];
                state.displayed = [];
            }
        }));

        // 5. Cargar censo de miembros (vista nueva; fallback al censo antiguo)
        try {
            let censoResult = await supabase
                .from("v_miembros_completo")
                .select("*")
                .order("created_at", { ascending: false });

            if (censoResult.error) {
                console.warn("v_miembros_completo no disponible, usando miembros_ocgc:", censoResult.error.message);
                censoResult = await supabase
                    .from("miembros_ocgc")
                    .select("*")
                    .order("created_at", { ascending: false });
            }

            if (censoResult.error) throw censoResult.error;
            censoData = censoResult.data || [];
            displayedCensoData = [...censoData];
        } catch (censoErr) {
            console.warn("No se pudo cargar el censo de miembros:", censoErr);
            censoData = [];
            displayedCensoData = [];
        }

        // 6. Cargar tokens de grupo activos (Cloud + Local si está disponible)
        try {
            const [{ data: grpTokens }, localTokensRes] = await Promise.all([
                supabase.from("form_tokens").select("*").eq("token_type", "group").eq("is_active", true),
                (hasSeparateLocalDb && localDbAvailable)
                    ? Promise.resolve(supabaseLocal.from("form_tokens").select("*").eq("token_type", "group").eq("is_active", true)).catch(() => ({ data: [] }))
                    : Promise.resolve({ data: [] })
            ]);
            groupTokensMap = {};
            (grpTokens || []).forEach(t => { groupTokensMap[t.form_slug] = t; });
            (localTokensRes?.data || []).forEach(t => {
                if ((formSettingsMap[t.form_slug]?.db_target || getFormTarget(t.form_slug)) === "local") {
                    groupTokensMap[t.form_slug] = t;
                }
            });
        } catch (tErr) {
            console.warn("No se pudieron cargar los tokens de grupo:", tErr);
            groupTokensMap = {};
        }

        // 7. Comprobar si hay respuestas de respaldo en la Nube para formularios que apuntan a Local
        await checkCloudFallbackRecords();

        populateDynamicFilters();
        populateChildrenFilters();
        populateCensoAgrupacionFilter();
        renderFormsControlView();
        renderTable(allData);
        renderChildrenTable();
        renderTenoresBajosTable();
        renderCensoView();
        setSection(currentSection);

    } catch (error) {
        console.error("Error loading data:", error);
        alert("Error al cargar datos. Verifica permisos.");
    }
}

function getUniqueValues(key) {
    const values = new Set();
    allData.forEach(row => {
        if (row[key]) values.add(row[key]);
    });
    return Array.from(values).sort();
}

function populateDynamicFilters() {
    populateSelect(filters.grupo, getUniqueValues('grupo'), "Grupo (Todos)");
    populateSelect(filters.instrument, getUniqueValues('instrument'), "Instrumento (Todos)");
    populateSelect(filters.concertAvailability, getUniqueValues('concertAvailability'), "Conciertos (Todos)");
    populateSelect(filters.rehearsalCommitment, getUniqueValues('rehearsalCommitment'), "Ensayos (Todos)");
}

function populateSelect(selectResult, options, defaultText) {
    selectResult.innerHTML = `<option value="">${defaultText}</option>`;
    options.forEach(opt => {
        selectResult.innerHTML += `<option value="${opt}">${opt}</option>`;
    });
}

function activeGroupKey() {
    return filters.grupo.value === 'coro' ? 'coro' : 'orquesta';
}

function refreshActiveView() {
    if (currentPartView === 'members') renderMembersView(displayedData);
    else if (currentPartView === 'sections') renderSectionsView(displayedData);
}

function renderTable(data) {
    displayedData = data;
    responsesBody.innerHTML = '';
    refreshActiveView();
    let count = 0;

    data.forEach(row => {
        count++;
        const date = row.created_at ? new Date(row.created_at).toLocaleString() : 'N/A';

        const grupoLabel = row.grupo === 'coro' ? 'Coro' : row.grupo === 'orquesta' ? 'Orquesta' : '-';

        const tr = `
            <tr>
                <td>${date}</td>
                <td><strong>${grupoLabel}</strong></td>
                <td><strong>${row.full_name || '-'}</strong></td>
                <td>${row.instrument || '-'}</td>
                <td>${row.concert_availability || '-'}</td>
                <td>${row.rehearsal_commitment || '-'}</td>
                <td>${row.absence_dates || '-'}</td>
                <td>${row.observations || '-'}</td>
            </tr>
        `;
        responsesBody.innerHTML += tr;
    });

    totalCount.textContent = allData.length;
    if (data.length !== allData.length) {
        filteredCountLabel.textContent = `(Filtrados: ${count})`;
    } else {
        filteredCountLabel.textContent = '';
    }
}

// Filter Logic
function applyFilters() {
    const filtersValues = {
        grupo: filters.grupo.value,
        instrument: filters.instrument.value,
        concertAvailability: filters.concertAvailability.value,
        rehearsalCommitment: filters.rehearsalCommitment.value
    };

    const filteredData = allData.filter(row => {
        return Object.keys(filtersValues).every(key => {
            const filterVal = filtersValues[key];
            if (!filterVal) return true;
            return row[key] === filterVal;
        });
    });

    renderTable(filteredData);
}

Object.values(filters).forEach(select => {
    select.addEventListener('change', applyFilters);
});

clearFiltersBtn.addEventListener('click', () => {
    Object.values(filters).forEach(select => select.value = "");
    applyFilters();
});

// =============================================================================
// Helper Functions (Formatting & Badges)
// =============================================================================

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatDateTime(value) {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatBirthDate(value) {
    if (!value) return "-";
    const parts = String(value).split("-");
    if (parts.length !== 3) return value;
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
}

function badge(value) {
    return value
        ? '<span class="badge badge-yes">Sí</span>'
        : '<span class="badge badge-no">No</span>';
}

function stackedCell(values, fallback = "-") {
    const items = values.map(v => String(v ?? "").trim()).filter(Boolean);
    if (!items.length) {
        return `<td class="cell-stack cell-empty">${escapeHtml(fallback)}</td>`;
    }
    const content = items.map(item => `<span class="cell-line">${escapeHtml(item)}</span>`).join("");
    return `<td class="cell-stack" title="${escapeHtml(items.join(" · "))}">${content}</td>`;
}

function shortCell(value, fallback = "-") {
    const text = value || fallback;
    return `<td class="cell-clip${value ? "" : " cell-empty"}" title="${escapeHtml(text)}">${escapeHtml(text)}</td>`;
}

function updateHeaderCounts() {
    if (currentSection === 'forms') {
        const dynTotal = dynamicFormsMeta.reduce((acc, f) => acc + (dynamicFormsState[f.slug]?.data?.length || 0), 0);
        const grandTotal = allData.length + afternoonData.length + childrenData.length + tenoresBajosData.length + censoData.length + dynTotal;
        totalCount.textContent = grandTotal;
        const dynSummary = dynamicFormsMeta
            .map(f => `${dynamicFormsState[f.slug]?.data?.length || 0} ${f.title.toLowerCase()}`)
            .join(', ');
        filteredCountLabel.textContent = `(Global: ${allData.length} participación, ${afternoonData.length} tarde, ${childrenData.length} coro infantil, ${tenoresBajosData.length} tenores/bajos, ${censoData.length} miembros${dynSummary ? ', ' + dynSummary : ''})`;
    } else if (currentSection === 'participation') {
        totalCount.textContent = allData.length;
        filteredCountLabel.textContent = displayedData.length !== allData.length ? `(${displayedData.length} filtrados)` : '';
    } else if (currentSection === 'afternoon') {
        totalCount.textContent = afternoonData.length;
        filteredCountLabel.textContent = '';
    } else if (currentSection === 'children') {
        totalCount.textContent = childrenData.length;
        filteredCountLabel.textContent = displayedChildrenData.length !== childrenData.length ? `(${displayedChildrenData.length} filtrados)` : '';
    } else if (currentSection === 'tenoresBajos') {
        totalCount.textContent = tenoresBajosData.length;
        filteredCountLabel.textContent = displayedTenoresBajosData.length !== tenoresBajosData.length ? `(${displayedTenoresBajosData.length} filtrados)` : '';
    } else if (currentSection === 'censo') {
        totalCount.textContent = censoData.length;
        filteredCountLabel.textContent = displayedCensoData.length !== censoData.length ? `(${displayedCensoData.length} filtrados)` : '';
    } else if (currentSection === 'scheduledExports') {
        totalCount.textContent = scheduledExportsData.length;
        filteredCountLabel.textContent = '';
    } else if (currentSection.startsWith('dyn:')) {
        const slug = currentSection.slice(4);
        const st = dynamicFormsState[slug];
        if (st) {
            totalCount.textContent = st.data.length;
            filteredCountLabel.textContent = st.displayed.length !== st.data.length ? `(${st.displayed.length} filtrados)` : '';
        }
    }
}

// =============================================================================
// Main Navigation & Sub-views Management
// =============================================================================

function setSection(sectionKey) {
    currentSection = sectionKey;

    Object.keys(navButtons).forEach(key => {
        if (navButtons[key]) navButtons[key].classList.toggle('active', key === sectionKey);
    });

    Object.keys(navSections).forEach(key => {
        if (navSections[key]) navSections[key].classList.toggle('hidden', key !== sectionKey);
    });

    if (subnavParticipation) {
        subnavParticipation.classList.toggle('hidden', sectionKey !== 'participation');
    }

    if (activeSectionTitle) {
        const titles = {
            forms: 'Control de Formularios',
            participation: 'Ficha de Participación',
            afternoon: 'Ensayos de Tarde',
            children: 'Coro Infantil',
            tenoresBajos: 'Convocatoria Tenores y Bajos',
            censo: 'Censo de Miembros OCGC',
            invitaciones: 'Invitaciones de Alta',
            scheduledExports: 'Envíos Programados'
        };
        if (sectionKey.startsWith('dyn:')) {
            const slug = sectionKey.slice(4);
            activeSectionTitle.textContent = dynamicFormsState[slug]?.form?.title || slug;
        } else {
            activeSectionTitle.textContent = titles[sectionKey] || '';
        }
    }

    if (sectionKey === 'forms') {
        renderFormsControlView();
    } else if (sectionKey === 'participation') {
        setPartView(currentPartView);
    } else if (sectionKey === 'afternoon') {
        renderAfternoonView(afternoonData);
    } else if (sectionKey === 'children') {
        renderChildrenTable();
    } else if (sectionKey === 'tenoresBajos') {
        renderTenoresBajosTable();
    } else if (sectionKey === 'censo') {
        renderCensoView();
    } else if (sectionKey === 'invitaciones') {
        window.__ocgcRefreshInvitaciones?.();
    } else if (sectionKey === 'scheduledExports') {
        populateScheduledExportFormOptions();
        loadScheduledExports();
    } else if (sectionKey.startsWith('dyn:')) {
        renderDynamicFormTable(sectionKey.slice(4));
    }

    updateHeaderCounts();
}

function setPartView(viewKey) {
    currentPartView = viewKey;

    Object.keys(partViewButtons).forEach(key => {
        if (partViewButtons[key]) partViewButtons[key].classList.toggle('active', key === viewKey);
    });

    Object.keys(partViewContainers).forEach(key => {
        if (partViewContainers[key]) partViewContainers[key].classList.toggle('hidden', key !== viewKey);
    });

    if (viewKey === 'members') renderMembersView(displayedData);
    else if (viewKey === 'sections') renderSectionsView(displayedData);
    else if (viewKey === 'table') renderTable(displayedData);
}

Object.keys(navButtons).forEach(key => {
    if (navButtons[key]) {
        navButtons[key].addEventListener('click', () => setSection(key));
    }
});

Object.keys(partViewButtons).forEach(key => {
    if (partViewButtons[key]) {
        partViewButtons[key].addEventListener('click', () => setPartView(key));
    }
});

// =============================================================================
// Afternoon Rehearsals View
// =============================================================================

function splitAfternoonDates(value) {
    return String(value || '')
        .split(',')
        .map(s => s.trim())
        .filter(s => s && s !== '-');
}

function getAfternoonDates() {
    const configured = (PROGRAM_CONFIG.afternoonRehearsals || []).map(r => r.date);
    const extra = [];
    afternoonData.forEach(row => {
        splitAfternoonDates(row.available_dates).forEach(d => {
            if (!configured.includes(d) && !extra.includes(d)) extra.push(d);
        });
    });
    return [...configured, ...extra];
}

function renderAfternoonView(data) {
    const container = document.getElementById('view-afternoon');
    if (!container) return;
    if (!data || data.length === 0) {
        container.innerHTML = emptyStateHTML();
        return;
    }

    const dates = getAfternoonDates();
    let html = '<table><thead><tr><th>Fecha</th><th>Nombre</th><th>Instrumento</th>';
    dates.forEach(d => { html += `<th>${d}</th>`; });
    html += '<th>Total</th></tr></thead><tbody>';

    data.forEach(row => {
        const chosen = splitAfternoonDates(row.available_dates);
        const created = row.created_at ? new Date(row.created_at).toLocaleString() : '-';
        html += `<tr>
            <td>${created}</td>
            <td><strong>${row.full_name || '-'}</strong></td>
            <td>${row.instrument || '-'}</td>`;
        dates.forEach(d => {
            const has = chosen.includes(d);
            html += `<td class="emoji-cell" style="${has ? 'color:#2e7d32;font-weight:700;' : 'color:#bbb;'}">${has ? '✓' : '–'}</td>`;
        });
        html += `<td class="pct-cell">${chosen.length}</td></tr>`;
    });

    html += '</tbody></table>';
    container.innerHTML = html;
}

// =============================================================================
// Forms Control View (Live Published / Closed Toggles)
// =============================================================================

function getScheduleBadgeMeta(scheduleState) {
    if (scheduleState.status === 'open') {
        return { className: 'badge-status active', text: '● Publicado' };
    }
    if (scheduleState.status === 'scheduled') {
        return { className: 'badge-status inactive', text: '🕒 Programado' };
    }
    if (scheduleState.status === 'expired') {
        return { className: 'badge-status inactive', text: '🔒 Cerrado por horario' };
    }
    return { className: 'badge-status inactive', text: '○ Oculto' };
}

function renderFormsControlView() {
    if (!formsControlGrid) return;

    const basePath = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/') + 1);
    const origin = window.location.origin;

    formsControlGrid.innerHTML = FORMS_REGISTRY.map(form => {
        const setting = formSettingsMap[form.slug] || {};
        const isPublished = setting.published !== undefined ? setting.published : form.defaultPublished;
        const accessType = setting.access_type || form.defaultAccessType || 'public';
        const dbTarget = setting.db_target || form.target || 'cloud';
        const openAt = setting.open_at || null;
        const closeAt = setting.close_at || null;
        const openAtInput = isoToLocalInput(openAt);
        const closeAtInput = isoToLocalInput(closeAt);
        const scheduleState = getFormScheduleState({
            published: isPublished,
            open_at: openAt,
            close_at: closeAt,
            updated_at: setting.updated_at || null
        });
        const badgeMeta = getScheduleBadgeMeta(scheduleState);
        const targetUnavailable = dbTarget === 'local' && hasSeparateLocalDb && !localDbAvailable;
        const title = setting.title || form.title;
        const description = setting.description || form.description;

        let responseCount = null;
        if (!targetUnavailable) {
            if (form.slug === 'asistencia') responseCount = allData.length;
            else if (form.slug === 'ensayos_tarde') responseCount = afternoonData.length;
            else if (form.slug === 'coro_infantil') responseCount = childrenData.length;
            else if (form.slug === 'tenores_bajos') responseCount = tenoresBajosData.length;
            else if (form.slug === 'registro') responseCount = censoData.length;
            else if (dynamicFormsState[form.slug]) responseCount = dynamicFormsState[form.slug].data.length;
        }

        const groupToken = groupTokensMap[form.slug];
        let displayUrl = '';
        let openUrl = '';
        let canCopy = true;

        if (accessType === 'public') {
            displayUrl = `${origin}${basePath}${form.href}`;
            openUrl = form.href;
        } else if (accessType === 'group') {
            if (groupToken) {
                displayUrl = `${origin}${basePath}${form.href}?t=${groupToken.token}`;
                openUrl = `${form.href}?t=${groupToken.token}`;
            } else {
                displayUrl = '(Sin enlace de WhatsApp activo. Créalo abajo)';
                canCopy = false;
            }
        } else if (accessType === 'invite') {
            displayUrl = '(Alta por invitación: gestiona los códigos en «Invitaciones de Alta»)';
            canCopy = false;
        } else {
            displayUrl = '(Acceso nominal: crea invitaciones personales abajo)';
            canCopy = false;
        }

        return `
            <div class="form-ctrl-card" data-slug="${form.slug}">
                <div>
                    <div class="form-ctrl-header">
                        <div>
                            <span style="font-size: 1.6rem; margin-right: 6px;">${form.icon || '📄'}</span>
                            <span class="badge" style="background:#f1f5f9; color:#475569;">${form.category || 'General'}</span>
                        </div>
                        <span class="${badgeMeta.className}" id="status-badge-${form.slug}">
                            ${badgeMeta.text}
                        </span>
                    </div>
                    <h3 class="form-ctrl-title">${escapeHtml(title)}</h3>
                    <p class="form-ctrl-desc">${escapeHtml(description)}</p>

                    <div style="margin-bottom: 14px; font-size: 0.88rem; color: #475569;">
                        Respuestas registradas: <strong style="color: #2c3e50; font-size: 1rem;" ${targetUnavailable ? 'title="Servidor local no disponible"' : (responseCount === null ? 'title="Sin vista de respuestas en el panel: consúltalas en Supabase"' : '')}>${responseCount === null ? '—' : responseCount}</strong>
                    </div>

                    <!-- Enlace según modo de acceso -->
                    <div style="display: flex; gap: 8px; margin-bottom: 14px;">
                        <input type="text" readonly value="${displayUrl}" id="url-input-${form.slug}" style="font-size: 0.8rem; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100%; background: #f8fafc; color: ${canCopy ? '#1e293b' : '#94a3b8'};">
                        <button type="button" class="btn btn-secondary btn-copy-link" data-slug="${form.slug}" ${canCopy ? '' : 'disabled style="opacity: 0.5; cursor: not-allowed;"'} style="padding: 6px 12px; font-size: 0.82rem; white-space: nowrap;">
                            Copiar
                        </button>
                    </div>

                    <!-- Selector de tipo de acceso -->
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; background: #f8fafc; padding: 8px 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <label style="font-size: 0.82rem; color: #475569; font-weight: 600; white-space: nowrap;">
                            Modo de acceso:
                        </label>
                        <select class="form-access-type-select" data-slug="${form.slug}" ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''} style="font-size: 0.82rem; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #1e293b; font-weight: 500; ${targetUnavailable ? 'opacity: 0.6; cursor: not-allowed;' : ''}">
                            <option value="public" ${accessType === 'public' ? 'selected' : ''}>🌐 Público</option>
                            <option value="group" ${accessType === 'group' ? 'selected' : ''}>👥 Enlace de grupo (WhatsApp)</option>
                            <option value="token" ${accessType === 'token' ? 'selected' : ''}>🔑 Token nominal (1 uso)</option>
                            <option value="invite" ${accessType === 'invite' ? 'selected' : ''}>📨 Invitación de alta (censo)</option>
                        </select>
                    </div>

                    <!-- Selector de base de datos destino -->
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; background: #f8fafc; padding: 8px 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <label style="font-size: 0.82rem; color: #475569; font-weight: 600; white-space: nowrap;">
                            Base de datos:
                        </label>
                        <select class="form-db-target-select" data-slug="${form.slug}" style="font-size: 0.82rem; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #1e293b; font-weight: 500;">
                            <option value="cloud" ${dbTarget === 'cloud' ? 'selected' : ''}>☁️ Nube (Cloud)</option>
                            <option value="local" ${dbTarget === 'local' ? 'selected' : ''}>🖥️ Local ${(hasSeparateLocalDb && !localDbAvailable) ? '(No disponible)' : '(Servidor propio)'}</option>
                        </select>
                    </div>

                    ${targetUnavailable ? `
                        <div style="margin-bottom: 12px; padding: 8px 10px; border-radius: 8px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 0.78rem; line-height: 1.4;">
                            ⚠️ <strong>Servidor propio no disponible:</strong> las nuevas respuestas se guardarán en la Nube como respaldo hasta que el servidor vuelva a estar en línea.
                        </div>
                    ` : ''}

                    ${(dbTarget === 'local' && (cloudFallbackCounts[form.slug] || 0) > 0) ? `
                        <div style="margin-bottom: 12px; padding: 8px 10px; border-radius: 8px; background: #fff7ed; border: 1px solid #fb923c; color: #9a3412; font-size: 0.78rem; line-height: 1.4;">
                            <div style="margin-bottom: 6px;">
                                📦 <strong>Respaldo en la Nube:</strong> hay <strong>${cloudFallbackCounts[form.slug]}</strong> registro(s) en Cloud pendientes de migrar al servidor local.
                            </div>
                            <button type="button" class="btn btn-secondary btn-migrate-fallback" data-slug="${form.slug}" ${!localDbAvailable ? 'disabled title="Servidor local no disponible"' : ''} style="width: 100%; font-size: 0.78rem; padding: 5px 8px;">
                                🔄 Migrar de Nube a Local
                            </button>
                        </div>
                    ` : ''}

                    <!-- Programación de apertura y cierre (hora de Canarias) -->
                    <div style="margin-bottom: 12px; background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <div style="font-size: 0.8rem; color: #475569; font-weight: 600; margin-bottom: 8px;">
                            🕒 Programación (hora de Canarias)
                        </div>
                        <div style="display: grid; gap: 6px; margin-bottom: 8px;">
                            <label style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.78rem; color: #475569;">
                                <span>Apertura:</span>
                                <input type="datetime-local" class="form-open-at-input" data-slug="${form.slug}" value="${openAtInput}" style="font-size: 0.78rem; padding: 4px 6px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #1e293b;">
                            </label>
                            <label style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.78rem; color: #475569;">
                                <span>Cierre:</span>
                                <input type="datetime-local" class="form-close-at-input" data-slug="${form.slug}" value="${closeAtInput}" style="font-size: 0.78rem; padding: 4px 6px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #1e293b;">
                            </label>
                        </div>
                        ${(openAt || closeAt) ? `
                            <div style="font-size: 0.75rem; color: #64748b; margin-bottom: 8px; line-height: 1.4;">
                                ${openAt ? `<div>Abre: <strong>${escapeHtml(formatScheduleDateTime(openAt))}</strong></div>` : ''}
                                ${closeAt ? `<div>Cierra: <strong>${escapeHtml(formatScheduleDateTime(closeAt))}</strong></div>` : ''}
                            </div>
                        ` : ''}
                        <div style="display: flex; gap: 6px;">
                            <button type="button" class="btn btn-secondary btn-save-schedule" data-slug="${form.slug}" ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''} style="flex: 1; font-size: 0.78rem; padding: 5px 8px; ${targetUnavailable ? 'opacity: 0.5; cursor: not-allowed;' : ''}">
                                Guardar horario
                            </button>
                            ${(openAt || closeAt) ? `
                                <button type="button" class="btn btn-secondary btn-clear-schedule" data-slug="${form.slug}" ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''} style="font-size: 0.78rem; padding: 5px 8px; ${targetUnavailable ? 'opacity: 0.5; cursor: not-allowed;' : ''}">
                                    Limpiar
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Botón para abrir modal de tokens según modo de acceso -->
                    <div style="margin-bottom: 14px;">
                        ${accessType === 'public'
                            ? `<div style="text-align: center; font-size: 0.8rem; color: #64748b; padding: 7px 10px; background: #f1f5f9; border-radius: 6px; font-weight: 500;">
                                 🌐 Formulario público (no requiere tokens)
                               </div>`
                            : accessType === 'group'
                            ? `<button type="button" class="btn btn-manage-tokens" data-slug="${form.slug}" data-type="group" ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''} style="width: 100%; font-size: 0.84rem; padding: 7px 12px; background: #fdf8ef; border: 1px solid #c9a765; color: #856a2f; font-weight: 600; border-radius: 6px; cursor: ${targetUnavailable ? 'not-allowed' : 'pointer'}; opacity: ${targetUnavailable ? '0.5' : '1'}; display: flex; align-items: center; justify-content: center; gap: 6px;">
                                 <span>👥</span> ${groupToken ? 'Gestionar enlace de WhatsApp' : '+ Crear enlace de WhatsApp'}
                               </button>`
                            : accessType === 'invite'
                            ? `<button type="button" class="btn btn-goto-invites" style="width: 100%; font-size: 0.84rem; padding: 7px 12px; background: #fdf8ef; border: 1px solid #c9a765; color: #856a2f; font-weight: 600; border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
                                 <span>📨</span> Gestionar invitaciones de alta
                               </button>`
                            : `<button type="button" class="btn btn-manage-tokens" data-slug="${form.slug}" data-type="nominal" ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''} style="width: 100%; font-size: 0.84rem; padding: 7px 12px; background: #fdf8ef; border: 1px solid #c9a765; color: #856a2f; font-weight: 600; border-radius: 6px; cursor: ${targetUnavailable ? 'not-allowed' : 'pointer'}; opacity: ${targetUnavailable ? '0.5' : '1'}; display: flex; align-items: center; justify-content: center; gap: 6px;">
                                 <span>👤</span> Gestionar invitaciones nominales
                               </button>`
                        }
                    </div>
                </div>

                <div class="form-ctrl-meta" style="margin-top: 10px; padding-top: 12px; border-top: 1px solid #f1f5f9;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <label class="switch">
                            <input type="checkbox" class="form-toggle-switch" data-slug="${form.slug}" ${isPublished ? 'checked' : ''} ${targetUnavailable ? 'disabled title="Servidor local no disponible"' : ''}>
                            <span class="slider"></span>
                        </label>
                        <span class="toggle-label" style="font-size: 0.88rem; font-weight: 600; color: #334155;">
                            ${isPublished ? 'Acceso abierto' : 'Acceso cerrado'}
                        </span>
                    </div>
                    ${openUrl && !targetUnavailable
                        ? `<a href="${openUrl}" target="_blank" rel="noopener" class="btn btn-secondary" style="font-size: 0.82rem; padding: 5px 12px;">
                             Abrir ↗
                           </a>`
                        : `<button type="button" class="btn btn-secondary" disabled style="font-size: 0.82rem; padding: 5px 12px; opacity: 0.5; cursor: not-allowed;">
                             Abrir ↗
                           </button>`
                    }
                </div>
            </div>
        `;
    }).join('');
}

async function checkCloudFallbackRecords() {
    cloudFallbackCounts = {};
    if (!hasSeparateLocalDb) {
        if (cloudFallbackAlert) cloudFallbackAlert.classList.add('hidden');
        return;
    }

    const localForms = FORMS_REGISTRY.filter(f =>
        f.table && f.slug !== 'registro' &&
        (formSettingsMap[f.slug]?.db_target || getFormTarget(f.slug)) === 'local'
    );

    if (localForms.length === 0) {
        if (cloudFallbackAlert) cloudFallbackAlert.classList.add('hidden');
        return;
    }

    const pendingSummary = [];
    await Promise.all(localForms.map(async (form) => {
        try {
            const { count, error } = await supabase
                .from(form.table)
                .select('id', { count: 'exact', head: true });
            if (!error && count > 0) {
                cloudFallbackCounts[form.slug] = count;
                pendingSummary.push(`${form.title}: ${count}`);
            }
        } catch {
            // Ignorar si no se puede consultar el recuento
        }
    }));

    if (cloudFallbackAlert && cloudFallbackMsg) {
        if (pendingSummary.length > 0) {
            cloudFallbackMsg.textContent = `📦 Hay registros guardados en la Nube como respaldo pendientes de migrar al servidor local → ${pendingSummary.join(' · ')}.`;
            cloudFallbackAlert.classList.remove('hidden');
        } else {
            cloudFallbackAlert.classList.add('hidden');
        }
    }
}

async function migrateCloudFallbackToLocal(slug) {
    const form = FORMS_REGISTRY.find(f => f.slug === slug);
    if (!form?.table) return;
    if (!localDbAvailable) {
        alert('El servidor local no está disponible en este momento. Conéctalo antes de migrar los registros.');
        return;
    }

    const { data: rows, error: readErr } = await supabase
        .from(form.table)
        .select('*');
    if (readErr) throw readErr;

    if (!rows || rows.length === 0) {
        await checkCloudFallbackRecords();
        renderFormsControlView();
        alert('No hay registros pendientes en la Nube para este formulario.');
        return;
    }

    if (!confirm(`Se copiarán ${rows.length} registro(s) de "${form.title}" desde la Nube al servidor local y se intentarán eliminar de la Nube. ¿Continuar?`)) {
        return;
    }

    const { error: upsertErr } = await supabaseLocal
        .from(form.table)
        .upsert(rows, { onConflict: 'id' });
    if (upsertErr) throw upsertErr;

    const ids = rows.map(r => r.id).filter(Boolean);
    const { error: delErr } = await supabase
        .from(form.table)
        .delete()
        .in('id', ids);

    if (delErr) {
        alert(`Se copiaron ${rows.length} registro(s) al servidor local, pero no se pudieron borrar de la Nube por permisos RLS (${delErr.message}).`);
    } else {
        alert(`Migración completada: ${rows.length} registro(s) movidos de la Nube al servidor local.`);
    }

    await loadData();
}

async function syncFormSettingsToLocal(slug) {
    if (!hasSeparateLocalDb) return;
    const s = formSettingsMap[slug] || {};
    const form = FORMS_REGISTRY.find(f => f.slug === slug);
    const dbTarget = s.db_target || form?.target || 'cloud';
    if (dbTarget !== 'local' || !localDbAvailable) return;
    const published = s.published !== undefined ? Boolean(s.published) : Boolean(form?.defaultPublished);
    const accessType = s.access_type || form?.defaultAccessType || 'public';
    const openAt = s.open_at || null;
    const closeAt = s.close_at || null;
    try {
        await setFormPublished(slug, published, supabaseLocal);
        await setFormAccessType(slug, accessType, supabaseLocal);
        await setFormSchedule(slug, { open_at: openAt, close_at: closeAt, published }, supabaseLocal);
    } catch (err) {
        console.warn(`No se pudo sincronizar form_settings de "${slug}" al servidor local:`, err);
    }
}

if (formsControlGrid) {
    formsControlGrid.addEventListener('change', async (e) => {
        // Toggle de publicado/oculto
        if (e.target.classList.contains('form-toggle-switch')) {
            const slug = e.target.dataset.slug;
            const checked = e.target.checked;
            if (isFormTargetUnavailable(slug)) {
                alert(`El servidor propio (Local) no está disponible en este momento. No se puede modificar "${slug}" mientras apunte a Local.`);
                e.target.checked = !checked;
                return;
            }
            e.target.disabled = true;

            try {
                const updatedRow = await setFormPublished(slug, checked, supabase);
                if (!formSettingsMap[slug]) formSettingsMap[slug] = {};
                formSettingsMap[slug].published = checked;
                if (updatedRow?.updated_at) formSettingsMap[slug].updated_at = updatedRow.updated_at;
                await syncFormSettingsToLocal(slug);

                const badgeElem = document.getElementById(`status-badge-${slug}`);
                if (badgeElem) {
                    const updatedSetting = formSettingsMap[slug];
                    const nextBadge = getScheduleBadgeMeta(getFormScheduleState(updatedSetting));
                    badgeElem.className = nextBadge.className;
                    badgeElem.textContent = nextBadge.text;
                }
                const card = e.target.closest('.form-ctrl-card');
                const labelElem = card?.querySelector('.toggle-label');
                if (labelElem) {
                    labelElem.textContent = checked ? 'Acceso abierto' : 'Acceso cerrado';
                }
            } catch (err) {
                console.error(`Error al actualizar estado de ${slug}:`, err);
                alert(`No se pudo actualizar el estado de "${slug}". Revisa los permisos de administración.`);
                e.target.checked = !checked;
            } finally {
                e.target.disabled = false;
            }
        }

        // Cambio de tipo de acceso (público / grupo / nominal)
        if (e.target.classList.contains('form-access-type-select')) {
            const slug = e.target.dataset.slug;
            const newType = e.target.value;
            const prev = formSettingsMap[slug]?.access_type || 'public';
            if (isFormTargetUnavailable(slug)) {
                alert(`El servidor propio (Local) no está disponible en este momento. No se puede modificar "${slug}" mientras apunte a Local.`);
                e.target.value = prev;
                return;
            }
            e.target.disabled = true;
            try {
                await setFormAccessType(slug, newType, supabase);
                if (!formSettingsMap[slug]) formSettingsMap[slug] = {};
                formSettingsMap[slug].access_type = newType;
                await syncFormSettingsToLocal(slug);
                renderFormsControlView();
            } catch (err) {
                console.error(`Error al actualizar tipo de acceso de ${slug}:`, err);
                alert(`No se pudo actualizar el tipo de acceso de "${slug}". Revisa los permisos.`);
                const prev = formSettingsMap[slug]?.access_type || 'public';
                e.target.value = prev;
            } finally {
                e.target.disabled = false;
            }
        }

        // Cambio de base de datos destino (cloud / local)
        if (e.target.classList.contains('form-db-target-select')) {
            const slug = e.target.dataset.slug;
            const prevTarget = formSettingsMap[slug]?.db_target || getFormTarget(slug) || 'cloud';
            const newTarget = e.target.value === 'local' ? 'local' : 'cloud';
            e.target.disabled = true;
            try {
                if (newTarget === 'local' && hasSeparateLocalDb) {
                    const dbHealth = await checkDatabaseAvailability('local', { force: true });
                    if (!dbHealth.available) {
                        localDbAvailable = false;
                        await checkLocalAdminStatus();
                        renderFormsControlView();
                        alert(`No se puede cambiar "${slug}" a Local porque el servidor propio no está disponible en este momento.`);
                        e.target.value = prevTarget;
                        return;
                    }
                    const localAdminOk = await checkLocalAdminStatus();
                    if (!localAdminOk) {
                        renderFormsControlView();
                        alert(`No se puede cambiar "${slug}" a Local porque tu sesión de administrador en el servidor local no está activa.`);
                        e.target.value = prevTarget;
                        return;
                    }
                }

                await setFormDbTarget(slug, newTarget, supabase);
                if (!formSettingsMap[slug]) formSettingsMap[slug] = {};
                formSettingsMap[slug].db_target = newTarget;
                await syncFormSettingsToLocal(slug);
                await loadData();
            } catch (err) {
                console.error(`Error al actualizar base de datos de ${slug}:`, err);
                alert(`No se pudo actualizar la base de datos de "${slug}". Revisa que la migración 0009 esté aplicada.`);
                e.target.value = prevTarget;
            } finally {
                e.target.disabled = false;
            }
        }
    });

    formsControlGrid.addEventListener('click', async (e) => {
        // Guardar programación de apertura/cierre
        const saveScheduleBtn = e.target.closest('.btn-save-schedule');
        if (saveScheduleBtn) {
            const slug = saveScheduleBtn.dataset.slug;
            if (isFormTargetUnavailable(slug)) {
                alert(`El servidor propio (Local) no está disponible en este momento. No se puede modificar la programación de "${slug}" mientras apunte a Local.`);
                return;
            }
            const card = saveScheduleBtn.closest('.form-ctrl-card');
            const openInput = card?.querySelector('.form-open-at-input');
            const closeInput = card?.querySelector('.form-close-at-input');

            const openAtIso = localInputToIso(openInput?.value || '');
            const closeAtIso = localInputToIso(closeInput?.value || '');

            if (openAtIso && closeAtIso && new Date(closeAtIso).getTime() <= new Date(openAtIso).getTime()) {
                alert('La fecha/hora de cierre debe ser posterior a la fecha/hora de apertura.');
                return;
            }

            saveScheduleBtn.disabled = true;
            try {
                const updatedRow = await setFormSchedule(slug, {
                    open_at: openAtIso,
                    close_at: closeAtIso
                }, supabase);
                if (!formSettingsMap[slug]) formSettingsMap[slug] = {};
                formSettingsMap[slug].open_at = openAtIso;
                formSettingsMap[slug].close_at = closeAtIso;
                if (updatedRow?.updated_at) formSettingsMap[slug].updated_at = updatedRow.updated_at;
                await syncFormSettingsToLocal(slug);
                renderFormsControlView();
            } catch (err) {
                console.error(`Error al guardar horario de ${slug}:`, err);
                alert(`No se pudo guardar la programación de "${slug}". Verifica que la migración 0011 esté aplicada.`);
            } finally {
                saveScheduleBtn.disabled = false;
            }
            return;
        }

        // Limpiar programación de apertura/cierre
        const clearScheduleBtn = e.target.closest('.btn-clear-schedule');
        if (clearScheduleBtn) {
            const slug = clearScheduleBtn.dataset.slug;
            if (isFormTargetUnavailable(slug)) {
                alert(`El servidor propio (Local) no está disponible en este momento. No se puede modificar la programación de "${slug}" mientras apunte a Local.`);
                return;
            }
            clearScheduleBtn.disabled = true;
            try {
                const updatedRow = await setFormSchedule(slug, { open_at: null, close_at: null }, supabase);
                if (!formSettingsMap[slug]) formSettingsMap[slug] = {};
                formSettingsMap[slug].open_at = null;
                formSettingsMap[slug].close_at = null;
                if (updatedRow?.updated_at) formSettingsMap[slug].updated_at = updatedRow.updated_at;
                await syncFormSettingsToLocal(slug);
                renderFormsControlView();
            } catch (err) {
                console.error(`Error al limpiar horario de ${slug}:`, err);
                alert(`No se pudo limpiar la programación de "${slug}".`);
            } finally {
                clearScheduleBtn.disabled = false;
            }
            return;
        }

        // Migrar registros de respaldo desde Cloud hacia el servidor local
        const migrateBtn = e.target.closest('.btn-migrate-fallback');
        if (migrateBtn) {
            const slug = migrateBtn.dataset.slug;
            migrateBtn.disabled = true;
            try {
                await migrateCloudFallbackToLocal(slug);
            } catch (err) {
                console.error(`Error migrando respaldo de ${slug}:`, err);
                alert(`No se pudo completar la migración: ${err.message}`);
            } finally {
                migrateBtn.disabled = false;
            }
            return;
        }

        // El alta de miembros se gestiona en su propia pestaña
        if (e.target.closest('.btn-goto-invites')) {
            setSection('invitaciones');
            return;
        }

        // Abrir modal de gestión de tokens
        const manageBtn = e.target.closest('.btn-manage-tokens');
        if (manageBtn) {
            openTokensModal(manageBtn.dataset.slug);
            return;
        }

        // Copiar enlace estándar
        const copyBtn = e.target.closest('.btn-copy-link');
        if (copyBtn) {
            const slug = copyBtn.dataset.slug;
            const input = document.getElementById(`url-input-${slug}`);
            if (input) {
                navigator.clipboard.writeText(input.value).then(() => {
                    const originalText = copyBtn.textContent;
                    copyBtn.textContent = '¡Copiado!';
                    copyBtn.style.backgroundColor = '#27ae60';
                    copyBtn.style.color = '#fff';
                    setTimeout(() => {
                        copyBtn.textContent = originalText;
                        copyBtn.style.backgroundColor = '';
                        copyBtn.style.color = '';
                    }, 2000);
                }).catch(() => {
                    input.select();
                    document.execCommand('copy');
                });
            }
        }
    });

    setInterval(async () => {
        if (!dashboardSection || dashboardSection.classList.contains('hidden')) return;
        const needsSync = FORMS_REGISTRY.some(form => {
            const s = formSettingsMap[form.slug];
            if (!s || (!s.open_at && !s.close_at)) return false;
            const effective = getFormScheduleState(s);
            return effective.open !== Boolean(s.published);
        });
        if (!needsSync) return;
        try {
            formSettingsMap = await fetchAllFormSettings(supabase);
            for (const form of FORMS_REGISTRY) {
                if (formSettingsMap[form.slug]?.db_target === 'local') {
                    await syncFormSettingsToLocal(form.slug);
                }
            }
            renderFormsControlView();
        } catch (err) {
            console.warn('Error al sincronizar programación automática:', err);
        }
    }, 30000);
}

// =============================================================================
// Coro Infantil Management
// =============================================================================

function populateChildrenFilters() {
    if (!childFilters.slot || !childFilters.rehearsal) return;
    const slots = Array.from(new Set(childrenData.map(r => r.audition_slot).filter(Boolean))).sort();
    const rehearsals = Array.from(new Set(childrenData.map(r => r.rehearsal_availability).filter(Boolean))).sort();

    childFilters.slot.innerHTML = '<option value="">Todas</option>' + slots.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
    childFilters.rehearsal.innerHTML = '<option value="">Todas</option>' + rehearsals.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
}

function matchesChildFilters(row) {
    const search = (childSearchInput?.value || '').trim().toLowerCase();
    if (search) {
        const haystack = [
            row.guardian_name,
            row.child_name,
            row.guardian_email,
            row.guardian_phone,
            row.guardian2_name,
            row.guardian2_email,
            row.guardian2_phone,
            row.emergency_phone
        ].filter(Boolean).join(' ').toLowerCase();

        if (!haystack.includes(search)) return false;
    }

    if (childFilters.slot?.value && row.audition_slot !== childFilters.slot.value) return false;
    if (childFilters.rehearsal?.value && row.rehearsal_availability !== childFilters.rehearsal.value) return false;
    if (childFilters.experience?.value) {
        const wanted = childFilters.experience.value === 'si';
        if (Boolean(row.choir_experience) !== wanted) return false;
    }
    return true;
}

function applyChildFilters() {
    displayedChildrenData = childrenData.filter(matchesChildFilters);
    renderChildrenTable();
    updateHeaderCounts();
}

function renderChildrenTable() {
    if (!childrenBody) return;
    if (displayedChildrenData.length === 0) {
        childrenBody.innerHTML = `<tr><td colspan="14" style="text-align:center; padding: 30px; color: #64748b;">
            ${childrenData.length ? 'Ninguna inscripción coincide con los filtros aplicados.' : 'Todavía no hay inscripciones registradas en el Coro Infantil.'}
        </td></tr>`;
        if (childrenFooter) childrenFooter.textContent = childrenData.length ? `Mostrando 0 de ${childrenData.length} inscripciones.` : '';
        return;
    }

    childrenBody.innerHTML = displayedChildrenData.map(row => `
        <tr data-id="${escapeHtml(row.id)}">
            <td>${escapeHtml(formatDateTime(row.created_at))}</td>
            ${stackedCell([row.guardian_name, row.guardian2_name])}
            ${stackedCell([row.guardian_relationship, row.guardian2_relationship])}
            ${stackedCell([row.guardian_phone, row.guardian2_phone])}
            ${stackedCell([row.guardian_email, row.guardian2_email])}
            <td><strong>${escapeHtml(row.child_name || '-')}</strong></td>
            <td>${escapeHtml(formatBirthDate(row.birth_date))}</td>
            <td>${escapeHtml(row.child_age ?? '-')}</td>
            <td>${badge(row.choir_experience)}</td>
            ${shortCell(row.audition_slot)}
            ${shortCell(row.rehearsal_availability)}
            <td>${badge(row.authorization_accepted)}</td>
            <td>${badge(row.data_protection_accepted)}</td>
            <td><button type="button" class="btn btn-secondary btn-child-detail" data-id="${escapeHtml(row.id)}" style="padding: 4px 10px; font-size: 0.82rem;">Ver</button></td>
        </tr>
    `).join('');

    if (childrenFooter) {
        childrenFooter.textContent = `Mostrando ${displayedChildrenData.length} de ${childrenData.length} inscripciones registradas.`;
    }
}

function openChildDetail(id) {
    const row = childrenData.find(item => String(item.id) === String(id));
    if (!row || !detailBody || !detailModal) return;

    const fields = [
        ["Fecha de inscripción", formatDateTime(row.created_at)],
        ["Adulto responsable 1", row.guardian_name],
        ["Parentesco", row.guardian_relationship],
        ["Teléfono de contacto", row.guardian_phone],
        ["Correo electrónico", row.guardian_email],
        ...(row.guardian2_name ? [
            ["Adulto responsable 2", row.guardian2_name],
            ["Parentesco (adulto 2)", row.guardian2_relationship],
            ["Teléfono (adulto 2)", row.guardian2_phone],
            ["Correo (adulto 2)", row.guardian2_email]
        ] : []),
        ["Teléfono de emergencia", row.emergency_phone || "No indicado"],
        ["Aspirante", row.child_name],
        ["Fecha de nacimiento", formatBirthDate(row.birth_date)],
        ["Edad", `${row.child_age} años`],
        ["Experiencia previa en coro", row.choir_experience ? "Sí" : "No"],
        ["Estudios musicales", row.musical_background || "Sin especificar"],
        ["Alergias / condiciones médicas", row.medical_notes || "Ninguna indicada"],
        ["Franja de audición", row.audition_slot],
        ["Disponibilidad de ensayos", row.rehearsal_availability],
        ["Autorización de participación", row.authorization_accepted ? "Aceptada" : "No aceptada"],
        ["Protección de datos", row.data_protection_accepted ? "Aceptada" : "No aceptada"]
    ];

    detailBody.innerHTML = fields.map(([label, value]) => `
        <dt>${escapeHtml(label)}</dt>
        <dd>${escapeHtml(value ?? "-")}</dd>
    `).join('');

    detailModal.classList.remove('hidden');
}

function closeChildDetail() {
    if (detailModal) detailModal.classList.add('hidden');
}

if (childSearchInput) childSearchInput.addEventListener('input', applyChildFilters);
if (childFilters.slot) childFilters.slot.addEventListener('change', applyChildFilters);
if (childFilters.rehearsal) childFilters.rehearsal.addEventListener('change', applyChildFilters);
if (childFilters.experience) childFilters.experience.addEventListener('change', applyChildFilters);

if (clearChildFiltersBtn) {
    clearChildFiltersBtn.addEventListener('click', () => {
        if (childSearchInput) childSearchInput.value = '';
        if (childFilters.slot) childFilters.slot.value = '';
        if (childFilters.rehearsal) childFilters.rehearsal.value = '';
        if (childFilters.experience) childFilters.experience.value = '';
        applyChildFilters();
    });
}

if (childrenBody) {
    childrenBody.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-child-detail');
        if (btn) {
            openChildDetail(btn.dataset.id);
            return;
        }
        const tr = e.target.closest('tr[data-id]');
        if (tr) {
            openChildDetail(tr.dataset.id);
        }
    });
}

if (detailClose) detailClose.addEventListener('click', closeChildDetail);
if (detailModal) {
    detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) closeChildDetail();
    });
}
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && detailModal && !detailModal.classList.contains('hidden')) {
        closeChildDetail();
    }
});

// =============================================================================
// Tenores y Bajos Management
// =============================================================================

function matchesTenoresBajosFilters(row) {
    const search = (tenoresSearchInput?.value || '').trim().toLowerCase();
    if (search) {
        const haystack = [
            row.full_name,
            row.email,
            row.phone,
            row.voice_type,
            row.attendance_justification,
            row.comments
        ].filter(Boolean).join(' ').toLowerCase();

        if (!haystack.includes(search)) return false;
    }

    if (tbFilters.voice?.value && row.voice_type !== tbFilters.voice.value) return false;
    if (tbFilters.experience?.value) {
        const wanted = tbFilters.experience.value === 'si';
        if (Boolean(row.previous_choir_experience) !== wanted) return false;
    }
    if (tbFilters.commitment?.value) {
        const wanted = tbFilters.commitment.value === 'si';
        if (Boolean(row.attendance_commitment) !== wanted) return false;
    }
    return true;
}

function applyTenoresBajosFilters() {
    displayedTenoresBajosData = tenoresBajosData.filter(matchesTenoresBajosFilters);
    renderTenoresBajosTable();
    updateHeaderCounts();
}

function renderTenoresBajosTable() {
    if (!tenoresBajosBody) return;
    if (displayedTenoresBajosData.length === 0) {
        tenoresBajosBody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding: 30px; color: #64748b;">
            ${tenoresBajosData.length ? 'Ninguna inscripción coincide con los filtros aplicados.' : 'Todavía no hay inscripciones registradas en Tenores y Bajos.'}
        </td></tr>`;
        if (tenoresBajosFooter) tenoresBajosFooter.textContent = tenoresBajosData.length ? `Mostrando 0 de ${tenoresBajosData.length} inscripciones.` : '';
        return;
    }

    tenoresBajosBody.innerHTML = displayedTenoresBajosData.map(row => `
        <tr data-id="${escapeHtml(row.id)}">
            <td>${escapeHtml(formatDateTime(row.created_at))}</td>
            <td><strong>${escapeHtml(row.full_name || '-')}</strong></td>
            <td>${escapeHtml(row.phone || '-')}</td>
            <td>${escapeHtml(row.email || '-')}</td>
            <td>${escapeHtml(row.voice_type || '-')}</td>
            <td>${badge(row.previous_choir_experience)}</td>
            <td>${badge(row.attendance_commitment)}</td>
            ${shortCell(row.attendance_justification)}
            ${shortCell(row.comments)}
            <td>${badge(row.data_protection_accepted)}</td>
            <td><button type="button" class="btn btn-secondary btn-tb-detail" data-id="${escapeHtml(row.id)}" style="padding: 4px 10px; font-size: 0.82rem;">Ver</button></td>
        </tr>
    `).join('');

    if (tenoresBajosFooter) {
        tenoresBajosFooter.textContent = `Mostrando ${displayedTenoresBajosData.length} de ${tenoresBajosData.length} inscripciones registradas.`;
    }
}

function openTenoresBajosDetail(id) {
    const row = tenoresBajosData.find(item => String(item.id) === String(id));
    if (!row || !detailBody || !detailModal) return;

    const fields = [
        ["Fecha de inscripción", formatDateTime(row.created_at)],
        ["Nombre y apellidos", row.full_name],
        ["Correo electrónico", row.email],
        ["Teléfono", row.phone],
        ["Registro vocal", row.voice_type],
        ["Experiencia previa en coro", row.previous_choir_experience ? "Sí" : "No"],
        ["Compromiso de asistencia", row.attendance_commitment ? "Sí, se compromete" : "No puede comprometerse"],
        ["Justificación", row.attendance_justification || "No aplica"],
        ["Observaciones", row.comments || "Ninguna"],
        ["Protección de datos", row.data_protection_accepted ? "Aceptada" : "No aceptada"]
    ];

    detailBody.innerHTML = fields.map(([label, value]) => `
        <dt>${escapeHtml(label)}</dt>
        <dd>${escapeHtml(value ?? "-")}</dd>
    `).join('');

    detailModal.classList.remove('hidden');
}

if (tenoresSearchInput) tenoresSearchInput.addEventListener('input', applyTenoresBajosFilters);
if (tbFilters.voice) tbFilters.voice.addEventListener('change', applyTenoresBajosFilters);
if (tbFilters.experience) tbFilters.experience.addEventListener('change', applyTenoresBajosFilters);
if (tbFilters.commitment) tbFilters.commitment.addEventListener('change', applyTenoresBajosFilters);

if (clearTbFiltersBtn) {
    clearTbFiltersBtn.addEventListener('click', () => {
        if (tenoresSearchInput) tenoresSearchInput.value = '';
        if (tbFilters.voice) tbFilters.voice.value = '';
        if (tbFilters.experience) tbFilters.experience.value = '';
        if (tbFilters.commitment) tbFilters.commitment.value = '';
        applyTenoresBajosFilters();
    });
}

if (tenoresBajosBody) {
    tenoresBajosBody.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn-tb-detail');
        if (btn) {
            openTenoresBajosDetail(btn.dataset.id);
            return;
        }
        const tr = e.target.closest('tr[data-id]');
        if (tr) {
            openTenoresBajosDetail(tr.dataset.id);
        }
    });
}

function pctRgb(p) {
    const x = Math.max(0, Math.min(1, p)) * 2;
    let r, g, b;
    if (x <= 1) {
        const k = x;
        r = Math.round(248 + (255 - 248) * k);
        g = Math.round(105 + (235 - 105) * k);
        b = Math.round(107 + (132 - 107) * k);
    } else {
        const k = x - 1;
        r = Math.round(255 + (99 - 255) * k);
        g = Math.round(235 + (190 - 235) * k);
        b = Math.round(132 + (123 - 132) * k);
    }
    return [r, g, b];
}

function pctColor(p) {
    const [r, g, b] = pctRgb(p);
    return `rgb(${r},${g},${b})`;
}

function emptyStateHTML() {
    return '<p style="padding: 20px; color: #666;">Sin datos para mostrar.</p>';
}

async function renderMembersView(data) {
    const container = viewContainers.members;
    if (data.length === 0) {
        container.innerHTML = emptyStateHTML();
        return;
    }
    const dates = await fetchRehearsalDates(activeGroupKey());
    const sorted = [...data].sort((a, b) =>
        (a.instrument || '').toLowerCase().localeCompare((b.instrument || '').toLowerCase()) ||
        (a.full_name || '').localeCompare(b.full_name || '')
    );
    const rehearsalCols = [];
    dates.forEach((d, i) => { if (!d.isConcert) rehearsalCols.push(i); });

    let html = `<table><thead><tr><th>Grupo</th><th>Nombre</th><th>Instrumento</th><th>Conciertos</th>`;
    dates.forEach(d => { html += `<th>${d.date}</th>`; });
    html += `<th>% Asistencia</th></tr></thead><tbody>`;

    sorted.forEach(row => {
        const emojis = dates.map(d => statusEmoji(row, d.date, d.isConcert));
        let greens = 0;
        rehearsalCols.forEach(i => { if (emojis[i] === "🟩") greens++; });
        const pct = rehearsalCols.length > 0 ? greens / rehearsalCols.length : null;
        html += `<tr><td>${row.grupo === 'coro' ? 'Coro' : row.grupo === 'orquesta' ? 'Orquesta' : '-'}</td>`;
        html += `<td><strong>${row.full_name || '-'}</strong></td>`;
        html += `<td>${row.instrument || '-'}</td>`;
        html += `<td>${row.concert_availability || '-'}</td>`;
        emojis.forEach(e => { html += `<td class="emoji-cell">${e}</td>`; });
        html += `<td class="pct-cell">${pct === null ? '-' : (pct * 100).toFixed(2) + '%'}</td></tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

async function renderSectionsView(data) {
    const container = viewContainers.sections;
    if (data.length === 0) {
        container.innerHTML = emptyStateHTML();
        return;
    }
    const dates = await fetchRehearsalDates(activeGroupKey());
    const instruments = Array.from(new Set(data.map(d => d.instrument || '-'))).sort();

    const counts = instruments.map(inst => {
        const rows = data.filter(r => (r.instrument || '-') === inst);
        return {
            inst,
            plantilla: rows.length,
            perDate: dates.map(d => rows.filter(r => statusEmoji(r, d.date, d.isConcert) === "🟩").length)
        };
    });
    const totals = dates.map((_, di) => counts.reduce((s, c) => s + c.perDate[di], 0));
    const totalPlantilla = counts.reduce((s, c) => s + c.plantilla, 0);

    const header = `<thead><tr><th>Instrumento</th><th>Plantilla</th>${dates.map(d => `<th>${d.date}</th>`).join('')}</tr></thead>`;

    let html = `<h3 class="summary-title">Conteos por sección</h3>`;
    html += `<table>${header}<tbody>`;
    counts.forEach(c => {
        html += `<tr><td>${c.inst}</td><td>${c.plantilla}</td>${c.perDate.map(n => `<td>${n}</td>`).join('')}</tr>`;
    });
    html += `<tr class="total-row"><td>TOTAL GENERAL</td><td>${totalPlantilla}</td>${totals.map(n => `<td>${n}</td>`).join('')}</tr></tbody></table>`;

    html += `<h3 class="summary-title">Porcentajes por sección</h3>`;
    html += `<table>${header}<tbody>`;
    counts.forEach(c => {
        html += `<tr><td>${c.inst}</td><td>${c.plantilla}</td>`;
        c.perDate.forEach(n => {
            const p = c.plantilla > 0 ? n / c.plantilla : null;
            html += `<td class="pct-cell" style="background-color:${p === null ? '' : pctColor(p)}">${p === null ? '-' : Math.round(p * 100) + '%'}</td>`;
        });
        html += `</tr>`;
    });
    html += `<tr class="total-row"><td>TOTAL GENERAL</td><td>${totalPlantilla}</td>`;
    dates.forEach((_, di) => {
        const p = totalPlantilla > 0 ? totals[di] / totalPlantilla : null;
        html += `<td class="pct-cell" style="background-color:${p === null ? '' : pctColor(p)}">${p === null ? '-' : Math.round(p * 100) + '%'}</td>`;
    });
    html += `</tr></tbody></table>`;

    container.innerHTML = html;
}

exportBtn.addEventListener('click', () => {
    if (currentSection === 'afternoon') return exportAfternoonCsv();
    if (currentSection === 'children') return exportChildrenCsv();
    if (currentSection === 'tenoresBajos') return exportTenoresBajosCsv();
    if (currentSection.startsWith('dyn:')) return exportDynamicFormCsv(currentSection.slice(4));
    if (currentSection === 'forms') {
        alert('Selecciona una sección con respuestas (Ficha de Participación, Ensayos de Tarde, Coro Infantil o Tenores y Bajos) para exportar sus datos.');
        return;
    }
    if (displayedData.length === 0) return;

    const headers = ["Fecha", "Grupo", "Nombre", "Instrumento", "Conciertos", "Ensayos", "Fechas Ausencia", "Observaciones"];
    const csvRows = [headers.join(',')];

    displayedData.forEach(row => {
        const date = row.created_at ? new Date(row.created_at).toLocaleString().replace(',', '') : 'N/A';
        const values = [
            date,
            `"${row.grupo === 'coro' ? 'Coro' : row.grupo === 'orquesta' ? 'Orquesta' : ''}"`,
            `"${row.full_name || ''}"`,
            `"${row.instrument || ''}"`,
            `"${row.concert_availability || ''}"`,
            `"${row.rehearsal_commitment || ''}"`,
            `"${row.absence_dates || ''}"`,
            `"${row.observations || ''}"`
        ];
        csvRows.push(values.join(','));
    });

    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "respuestas_formulario.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

// Load Rehearsal Dates (per group, cached)
async function fetchRehearsalDates(group = 'orquesta') {
    const key = group === 'coro' ? 'coro' : 'orquesta';
    if (datesCache[key]) return datesCache[key];
    try {
        const response = await fetch(`assets/fechas_ensayos_${key}.txt`);
        if (!response.ok) return [];
        const text = await response.text();
        datesCache[key] = text.split('\n')
            .filter(line => line.trim().length > 0)
            .map(line => {
                const parts = line.split('|');
                return {
                    date: (parts[0] || '').trim(),
                    isConcert: ((parts[1] || '').trim().toLowerCase().includes('concierto'))
                };
            });
        return datesCache[key];
    } catch (error) {
        console.error("Error fetching rehearsal dates:", error);
        return [];
    }
}

// Compatibilidad: "Participa" (formato antiguo) = todos los conciertos.
// Formato nuevo: lista de fechas separadas por comas.
function attendsConcert(row, date) {
    const value = (row.concert_availability || "").trim();
    if (!value || value === "No participa") return false;
    if (value === "Participa") return true;
    return value.split(',').map(v => v.trim()).includes(date);
}

function statusEmoji(row, date, isConcert) {
    const commitment = row.rehearsal_commitment;
    if (isConcert) {
        return attendsConcert(row, date) ? "🟩" : "🟥";
    }
    if (commitment === "Asistencia regular") return "🟩";
    if (commitment === "No puedo comprometer asistencia regular") return "🟧";
    if (commitment === "Asistencia a la mayoría, salvo fechas") {
        const absences = (row.absence_dates || "").split(',').map(d => d.trim());
        return absences.includes(date) ? "🟥" : "🟩";
    }
    return "-";
}

function colLetter(index) {
    let letters = '';
    let n = index;
    while (n > 0) {
        const rem = (n - 1) % 26;
        letters = String.fromCharCode(65 + rem) + letters;
        n = Math.floor((n - 1) / 26);
    }
    return letters;
}

function compareByInstrument(a, b) {
    return (a.instrument || "").toLowerCase().localeCompare((b.instrument || "").toLowerCase());
}

function dedupeLatest(rows) {
    const byKey = new Map();
    rows.forEach(row => {
        const key = `${(row.instrument || "-").trim().toLowerCase()}|${(row.full_name || "").trim().toLowerCase()}`;
        const prev = byKey.get(key);
        if (!prev || new Date(row.created_at || 0) > new Date(prev.created_at || 0)) {
            byKey.set(key, row);
        }
    });
    return Array.from(byKey.values());
}

async function addGroupSheets(workbook, rows, group, mixed) {
    const rehearsalDates = await fetchRehearsalDates(group);

    const sortedData = [...rows].sort(compareByInstrument);
    const instruments = Array.from(new Set(sortedData.map(d => d.instrument || "-"))).sort();
    const lastDataRow = sortedData.length + 1;
    const groupLabel = group === 'coro' ? 'Coro' : 'Orquesta';

    // Orden de hojas: Resumen -> Detalle -> Observaciones
    const ws2 = workbook.addWorksheet(mixed ? `Resumen ${groupLabel}` : "Resumen Totales");
    const ws1 = workbook.addWorksheet(mixed ? `Detalle ${groupLabel}` : "Asistencias Detalladas");
    ws1.addRow(["Nombre", "Instrumento", "Conciertos", ...rehearsalDates.map(d => d.date), "% Asistencia"]);

    const rehearsalCols = [];
    rehearsalDates.forEach((d, i) => {
        const col = 4 + i;
        if (!d.isConcert) rehearsalCols.push(col);
    });

    sortedData.forEach(row => {
        const availability = row.concert_availability || "";

        const values = [
            row.full_name || '-',
            row.instrument || '-',
            availability || '-'
        ];

        rehearsalDates.forEach(({ date, isConcert }) => {
            values.push(statusEmoji(row, date, isConcert));
        });

        const rowObj = ws1.addRow(values);

        if (rehearsalCols.length > 0) {
            const sumTerms = rehearsalCols.map(c => `IF(${colLetter(c)}${rowObj.number}="🟩",1,0)`).join("+");
            const pctCell = rowObj.getCell(4 + rehearsalDates.length);
            pctCell.value = {
                formula: `IF(${rehearsalCols.length}=0,"",(${sumTerms})/${rehearsalCols.length})`
            };
            pctCell.numFmt = '0.00%';
        }
    });

    ws1.getColumn(1).width = 30;
    ws1.getColumn(2).width = 20;
    ws1.getColumn(3).width = 25;
    rehearsalDates.forEach((_, i) => ws1.getColumn(4 + i).width = 10);
    if (rehearsalDates.length > 0) ws1.getColumn(4 + rehearsalDates.length).width = 14;

    if (rehearsalCols.length > 0) {
        const pctCol = colLetter(4 + rehearsalDates.length);
        ws1.addConditionalFormatting({
            ref: `${pctCol}2:${pctCol}${lastDataRow}`,
            rules: [{
                type: 'colorScale',
                cfvo: [
                    { type: 'num', value: 0 },
                    { type: 'num', value: 0.5 },
                    { type: 'num', value: 1 }
                ],
                color: [
                    { argb: 'FFF8696B' },
                    { argb: 'FFFFEB84' },
                    { argb: 'FF63BE7B' }
                ],
                priority: 1
            }]
        });
    }

    // --- Resumen Totales (recuentos + porcentajes debajo) ---
    const detailRef = `'${ws1.name}'`;
    const totalRowIndex = 2 + instruments.length;
    const pctHeaderRow = totalRowIndex + 2;
    const pctStartRow = pctHeaderRow + 1;
    const pctTotalRow = pctStartRow + instruments.length;

    ws2.addRow(["Instrumento", "Plantilla", ...rehearsalDates.map(d => d.date)]);

    instruments.forEach((inst, idx) => {
        const r = 2 + idx;
        ws2.getCell(r, 1).value = inst;
        ws2.getCell(r, 2).value = {
            formula: `COUNTIF(${detailRef}!$B$2:$B$${lastDataRow},$A${r})`
        };
        rehearsalDates.forEach((d, di) => {
            const dateCol = colLetter(4 + di);
            ws2.getCell(r, 3 + di).value = {
                formula: `SUMPRODUCT((${detailRef}!$B$2:$B$${lastDataRow}=$A${r})*(${detailRef}!${dateCol}$2:${dateCol}$${lastDataRow}="🟩"))`
            };
        });
    });

    ws2.getCell(totalRowIndex, 1).value = "TOTAL GENERAL";
    ws2.getCell(totalRowIndex, 2).value = {
        formula: `COUNTA(${detailRef}!$B$2:$B$${lastDataRow})`
    };
    rehearsalDates.forEach((d, di) => {
        const dateCol = colLetter(4 + di);
        ws2.getCell(totalRowIndex, 3 + di).value = {
            formula: `SUMPRODUCT(--(${detailRef}!${dateCol}2:${dateCol}${lastDataRow}="🟩"))`
        };
    });

    ws2.addRow([]);
    ws2.addRow(["Instrumento", "Plantilla", ...rehearsalDates.map(d => d.date)]);

    instruments.forEach((inst, idx) => {
        const r = pctStartRow + idx;
        const c = 2 + idx;
        ws2.getCell(r, 1).value = inst;
        ws2.getCell(r, 2).value = { formula: `=$B$${c}` };
        rehearsalDates.forEach((d, di) => {
            const col = 3 + di;
            ws2.getCell(r, col).value = {
                formula: `IF($B$${c}=0,"",${colLetter(col)}$${c}/$B$${c})`
            };
            ws2.getCell(r, col).numFmt = '0%';
        });
    });

    ws2.getCell(pctTotalRow, 1).value = "TOTAL GENERAL";
    ws2.getCell(pctTotalRow, 2).value = { formula: `=$B$${totalRowIndex}` };
    rehearsalDates.forEach((d, di) => {
        const col = 3 + di;
        ws2.getCell(pctTotalRow, col).value = {
            formula: `IF($B$${totalRowIndex}=0,"",${colLetter(col)}$${totalRowIndex}/$B$${totalRowIndex})`
        };
        ws2.getCell(pctTotalRow, col).numFmt = '0%';
    });

    ws2.getColumn(1).width = 20;
    ws2.getColumn(2).width = 20;
    rehearsalDates.forEach((_, i) => ws2.getColumn(3 + i).width = 12);

    if (rehearsalDates.length > 0) {
        ws2.addConditionalFormatting({
            ref: `C${pctStartRow}:${colLetter(2 + rehearsalDates.length)}${pctTotalRow}`,
            rules: [{
                type: 'colorScale',
                cfvo: [
                    { type: 'num', value: 0 },
                    { type: 'num', value: 0.5 },
                    { type: 'num', value: 1 }
                ],
                color: [
                    { argb: 'FFF8696B' },
                    { argb: 'FFFFEB84' },
                    { argb: 'FF63BE7B' }
                ],
                priority: 1
            }]
        });
    }

    // --- Observaciones Especiales ---
    const observationsData = sortedData
        .filter(row => (row.observations || "").trim().length > 0)
        .map(row => ({
            "Nombre": row.full_name || '-',
            "Instrumento": row.instrument || '-',
            "Tipo Asistencia": row.rehearsal_commitment || '-',
            "Observaciones": row.observations
        }));

    if (observationsData.length > 0) {
        const ws4 = workbook.addWorksheet(mixed ? `Observaciones ${groupLabel}` : "Observaciones Especiales");
        ws4.addRow(["Nombre", "Instrumento", "Tipo Asistencia", "Observaciones"]);
        observationsData.forEach(o => ws4.addRow([o.Nombre, o.Instrumento, o["Tipo Asistencia"], o.Observaciones]));
        ws4.getColumn(1).width = 30;
        ws4.getColumn(2).width = 20;
        ws4.getColumn(3).width = 30;
        ws4.getColumn(4).width = 80;
    }
}

exportExcelBtn.addEventListener('click', async () => {
    if (currentSection === 'afternoon') return exportAfternoonExcel();
    if (currentSection === 'children') return exportChildrenExcel();
    if (currentSection === 'tenoresBajos') return exportTenoresBajosExcel();
    if (currentSection.startsWith('dyn:')) return exportDynamicFormExcel(currentSection.slice(4));
    if (currentSection === 'forms') {
        alert('Selecciona una sección con respuestas (Ficha de Participación, Ensayos de Tarde, Coro Infantil o Tenores y Bajos) para exportar sus datos.');
        return;
    }
    if (displayedData.length === 0) return;

    const sortedData = dedupeLatest(displayedData).sort(compareByInstrument);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "OCGC";
    workbook.created = new Date();
    workbook.calcProperties = { fullCalcOnLoad: true };

    const coroRows = sortedData.filter(row => row.grupo === 'coro');
    const orquestaRows = sortedData.filter(row => row.grupo !== 'coro');
    const mixed = coroRows.length > 0 && orquestaRows.length > 0;

    if (orquestaRows.length > 0) await addGroupSheets(workbook, orquestaRows, 'orquesta', mixed);
    if (coroRows.length > 0) await addGroupSheets(workbook, coroRows, 'coro', mixed);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = PROGRAM_CONFIG.exportFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
});

// ==================== Exportación PDF ====================
// Espejo exacto de la exportación a Excel: mismas tablas, mismo orden,
// mismos valores calculados y misma escala de color de los formatos condicionales.
// Detalle y Resumen en A4 horizontal ajustados al ancho; Observaciones en A4 vertical.

const PDF_EMOJI_FILL = { '🟩': [99, 190, 123], '🟥': [248, 105, 107], '🟧': [251, 172, 119] };
const PDF_MARGIN = 10;
const PDF_LINE = { lineColor: [170, 170, 170], lineWidth: 0.1 };

function pdfTitleRow(title, colSpan) {
    return [{
        content: title,
        colSpan,
        styles: { halign: 'left', fontStyle: 'bold', fontSize: 10, fillColor: [255, 255, 255], textColor: 40, cellPadding: { top: 0.5, bottom: 2, left: 0.5, right: 0 } }
    }];
}

function pdfTotalStyle(data) {
    if (data.section === 'body' && data.row.raw[0] === 'TOTAL GENERAL') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [240, 240, 240];
    }
}

async function addGroupPdfSections(doc, rows, group, mixed, firstPage) {
    const rehearsalDates = await fetchRehearsalDates(group);
    const sortedData = [...rows].sort(compareByInstrument);
    const instruments = Array.from(new Set(sortedData.map(d => d.instrument || "-"))).sort();
    const groupLabel = group === 'coro' ? 'Coro' : 'Orquesta';
    const detailTitle = mixed ? `Detalle ${groupLabel}` : "Asistencias Detalladas";
    const summaryTitle = mixed ? `Resumen ${groupLabel}` : "Resumen Totales";
    const obsTitle = mixed ? `Observaciones ${groupLabel}` : "Observaciones Especiales";
    const rehearsalCount = rehearsalDates.filter(d => !d.isConcert).length;

    const greensFor = (rowFilter, { date, isConcert }) =>
        sortedData.filter(r => (!rowFilter || rowFilter(r)) && statusEmoji(r, date, isConcert) === '🟩').length;

    // --- Resumen Totales (página propia: recuentos + porcentajes debajo) ---
    if (!firstPage) doc.addPage('a4', 'landscape');

    const plantillaOf = inst => sortedData.filter(r => (r.instrument || '-') === inst).length;
    const summaryHead = ["Instrumento", "Plantilla", ...rehearsalDates.map(d => d.date)];
    const compactMargin = { left: PDF_MARGIN, right: PDF_MARGIN, top: PDF_MARGIN };
    const compactStyles = { fontSize: 6, cellPadding: 0.7, halign: 'center', textColor: 30, overflow: 'linebreak', ...PDF_LINE };
    const compactHead = { fillColor: [238, 238, 238], textColor: 30, fontStyle: 'bold', fontSize: 6 };

    doc.autoTable({
        head: [pdfTitleRow(summaryTitle, 2 + rehearsalDates.length), summaryHead],
        body: [
            ...instruments.map(inst => [
                inst,
                plantillaOf(inst),
                ...rehearsalDates.map(d => greensFor(r => (r.instrument || '-') === inst, d))
            ]),
            ["TOTAL GENERAL", sortedData.length, ...rehearsalDates.map(d => greensFor(null, d))]
        ],
        margin: compactMargin,
        tableWidth: 'auto',
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: { 0: { halign: 'left', cellWidth: 38 }, 1: { cellWidth: 26 } },
        didParseCell: pdfTotalStyle
    });

    doc.autoTable({
        head: [summaryHead],
        body: [
            ...instruments.map(inst => {
                const pl = plantillaOf(inst);
                return [
                    inst,
                    pl,
                    ...rehearsalDates.map(d => {
                        const c = greensFor(r => (r.instrument || '-') === inst, d);
                        return pl === 0 ? '' : c / pl;
                    })
                ];
            }),
            ["TOTAL GENERAL",
                sortedData.length,
                ...rehearsalDates.map(d => {
                    const c = greensFor(null, d);
                    return sortedData.length === 0 ? '' : c / sortedData.length;
                })
            ]
        ],
        startY: doc.lastAutoTable.finalY + 5,
        margin: compactMargin,
        tableWidth: 'auto',
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: { 0: { halign: 'left', cellWidth: 38 }, 1: { cellWidth: 26 } },
        didParseCell: (data) => {
            pdfTotalStyle(data);
            if (data.section === 'body' && data.column.index > 1 && typeof data.cell.raw === 'number') {
                data.cell.text = [Math.round(data.cell.raw * 100) + '%'];
                data.cell.styles.fillColor = pctRgb(data.cell.raw);
            }
        }
    });

    // --- Detalle del grupo (página nueva) ---
    doc.addPage('a4', 'landscape');
    const pctColIndex = 3 + rehearsalDates.length;

    // Anchura de Nombre ajustada al nombre más largo
    doc.setFontSize(compactStyles.fontSize);
    let longestName = "Nombre";
    sortedData.forEach(row => {
        const n = row.full_name || '-';
        if (doc.getTextWidth(n) > doc.getTextWidth(longestName)) longestName = n;
    });
    const nameW = Math.ceil(doc.getTextWidth(longestName)) + 2.5;

    const longestDate = rehearsalDates.reduce((a, d) => (d.date.length > a.length ? d.date : a), "");
    const minDateW = Math.ceil(doc.getTextWidth(longestDate)) + 2;

    const availPerDate = Math.floor((275 - (nameW + 14 + 14 + 16)) / Math.max(1, rehearsalDates.length));
    const dateW = Math.max(minDateW, Math.min(16, availPerDate));

    // Márgenes izquierdo y derecho igualados: si el ancho total excede el útil,
    // se escalan proporcionalmente todas las columnas para que la tabla quepa.
    const layout = [
        [0, nameW],
        [1, 14],
        [2, 14],
        [pctColIndex, 16],
        ...rehearsalDates.map((_, i) => [3 + i, dateW])
    ];
    const totalW = layout.reduce((s, [, w]) => s + w, 0);
    if (totalW > 275) {
        const k = 275 / totalW;
        layout.forEach(col => { col[1] = Math.max(3, Math.floor(col[1] * k * 100) / 100); });
    }

    const detailColumns = {};
    layout.forEach(([idx, w]) => {
        const base = (idx === 0 || idx === 1) ? { halign: 'left' } : {};
        detailColumns[idx] = { ...base, cellWidth: w };
    });

    doc.autoTable({
        head: [
            pdfTitleRow(detailTitle, 4 + rehearsalDates.length),
            ["Nombre", "Instrumento", "Conciertos", ...rehearsalDates.map(d => d.date), "% Asistencia"]
        ],
        body: sortedData.map(row => {
            const pct = rehearsalCount > 0
                ? rehearsalDates.filter(d => !d.isConcert && statusEmoji(row, d.date, false) === '🟩').length / rehearsalCount
                : '';
            return [
                row.full_name || '-',
                row.instrument || '-',
                row.concert_availability || '-',
                ...rehearsalDates.map(({ date, isConcert }) => statusEmoji(row, date, isConcert)),
                pct
            ];
        }),
        margin: compactMargin,
        tableWidth: layout.reduce((s, [, w]) => s + w, 0),
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: detailColumns,
        didParseCell: (data) => {
            if (data.section !== 'body') return;
            const fill = PDF_EMOJI_FILL[data.cell.raw];
            if (fill) {
                data.cell.styles.fillColor = fill;
                data.cell.text = [''];
            } else if (data.column.index === pctColIndex && typeof data.cell.raw === 'number') {
                data.cell.text = [(data.cell.raw * 100).toFixed(2) + '%'];
                data.cell.styles.fillColor = pctRgb(data.cell.raw);
            }
        }
    });

    // --- Observaciones (página nueva vertical) ---
    const observationsData = sortedData
        .filter(row => (row.observations || "").trim().length > 0)
        .map(row => [
            row.full_name || '-',
            row.instrument || '-',
            row.rehearsal_commitment || '-',
            row.observations
        ]);

    if (observationsData.length > 0) {
        doc.addPage('a4', 'portrait');
        doc.autoTable({
            head: [pdfTitleRow(obsTitle, 4), ["Nombre", "Instrumento", "Tipo Asistencia", "Observaciones"]],
            body: observationsData,
            margin: compactMargin,
            tableWidth: 'auto',
            styles: { fontSize: 7, cellPadding: 1.2, halign: 'left', valign: 'top', textColor: 30, ...PDF_LINE },
            headStyles: { fillColor: [238, 238, 238], textColor: 30, fontStyle: 'bold', fontSize: 7 },
            columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 24 }, 2: { cellWidth: 42 }, 3: { cellWidth: 'auto' } },
            didParseCell: pdfTotalStyle
        });
    }
}

exportPdfBtn.addEventListener('click', async () => {
    if (currentSection === 'afternoon') return exportAfternoonPdf();
    if (currentSection === 'children') return exportChildrenPdf();
    if (currentSection === 'tenoresBajos') return exportTenoresBajosPdf();
    if (currentSection.startsWith('dyn:')) return exportDynamicFormPdf(currentSection.slice(4));
    if (currentSection === 'forms') {
        alert('Selecciona una sección con respuestas para exportar.');
        return;
    }
    if (displayedData.length === 0) return;
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert('No se pudo cargar el generador de PDF.');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    const sortedData = dedupeLatest(displayedData);

    const coroRows = sortedData.filter(row => row.grupo === 'coro');
    const orquestaRows = sortedData.filter(row => row.grupo !== 'coro');
    const mixed = coroRows.length > 0 && orquestaRows.length > 0;

    let firstPage = true;
    if (orquestaRows.length > 0) {
        await addGroupPdfSections(doc, orquestaRows, 'orquesta', mixed, firstPage);
        firstPage = false;
    }
    if (coroRows.length > 0) {
        await addGroupPdfSections(doc, coroRows, 'coro', mixed, firstPage);
    }

    doc.save(PROGRAM_CONFIG.exportFileName.replace(/\.xlsx$/i, '') + '.pdf');
});

// ==================== Exportación "Ensayos de tarde" ====================
// Versión paralela a la exportación de asistencia, pero limitada a las fechas
// posibles de la tarde (PROGRAM_CONFIG.afternoonRehearsals):
//   Excel: "Resumen Totales" + "Disponibilidad Detallada" (con % y escala de color).
//   PDF:   espejo exacto (Resumen + Detalle) en A4 horizontal.

const AFTERNOON_EMOJI_FILL = { '🟩': [99, 190, 123], '🟥': [248, 105, 107] };

function afternoonDates() {
    return (PROGRAM_CONFIG.afternoonRehearsals || []).map(r => r.date);
}

function statusAfternoonEmoji(row, date) {
    return splitAfternoonDates(row.available_dates).includes(date) ? '🟩' : '🟥';
}

function addAfternoonSheets(workbook, rows) {
    const dates = afternoonDates();
    const sortedData = [...rows].sort(compareByInstrument);
    const instruments = Array.from(new Set(sortedData.map(d => d.instrument || "-"))).sort();
    const lastDataRow = sortedData.length + 1;

    // Orden de hojas: Resumen -> Detalle
    const ws2 = workbook.addWorksheet("Resumen Totales");
    const ws1 = workbook.addWorksheet("Disponibilidad Detallada");
    ws1.addRow(["Nombre", "Instrumento", ...dates, "% Disponibilidad"]);

    const dateCols = dates.map((_, i) => 3 + i);

    sortedData.forEach(row => {
        const values = [row.full_name || '-', row.instrument || '-'];
        dates.forEach(d => values.push(statusAfternoonEmoji(row, d)));
        const rowObj = ws1.addRow(values);

        if (dateCols.length > 0) {
            const sumTerms = dateCols.map(c => `IF(${colLetter(c)}${rowObj.number}="🟩",1,0)`).join("+");
            const pctCell = rowObj.getCell(3 + dates.length);
            pctCell.value = {
                formula: `IF(${dateCols.length}=0,"",(${sumTerms})/${dateCols.length})`
            };
            pctCell.numFmt = '0.00%';
        }
    });

    ws1.getColumn(1).width = 30;
    ws1.getColumn(2).width = 20;
    dates.forEach((_, i) => ws1.getColumn(3 + i).width = 10);
    if (dates.length > 0) ws1.getColumn(3 + dates.length).width = 16;

    if (dateCols.length > 0) {
        const pctCol = colLetter(3 + dates.length);
        ws1.addConditionalFormatting({
            ref: `${pctCol}2:${pctCol}${lastDataRow}`,
            rules: [{
                type: 'colorScale',
                cfvo: [
                    { type: 'num', value: 0 },
                    { type: 'num', value: 0.5 },
                    { type: 'num', value: 1 }
                ],
                color: [
                    { argb: 'FFF8696B' },
                    { argb: 'FFFFEB84' },
                    { argb: 'FF63BE7B' }
                ],
                priority: 1
            }]
        });
    }

    // --- Resumen Totales (recuentos + porcentajes debajo) ---
    const detailRef = `'${ws1.name}'`;
    const totalRowIndex = 2 + instruments.length;
    const pctStartRow = totalRowIndex + 3;
    const pctTotalRow = pctStartRow + instruments.length;

    ws2.addRow(["Instrumento", "Plantilla", ...dates]);

    instruments.forEach((inst, idx) => {
        const r = 2 + idx;
        ws2.getCell(r, 1).value = inst;
        ws2.getCell(r, 2).value = {
            formula: `COUNTIF(${detailRef}!$B$2:$B$${lastDataRow},$A${r})`
        };
        dates.forEach((d, di) => {
            const dateCol = colLetter(3 + di);
            ws2.getCell(r, 3 + di).value = {
                formula: `SUMPRODUCT((${detailRef}!$B$2:$B$${lastDataRow}=$A${r})*(${detailRef}!${dateCol}$2:${dateCol}$${lastDataRow}="🟩"))`
            };
        });
    });

    ws2.getCell(totalRowIndex, 1).value = "TOTAL GENERAL";
    ws2.getCell(totalRowIndex, 2).value = {
        formula: `COUNTA(${detailRef}!$B$2:$B$${lastDataRow})`
    };
    dates.forEach((d, di) => {
        const dateCol = colLetter(3 + di);
        ws2.getCell(totalRowIndex, 3 + di).value = {
            formula: `SUMPRODUCT(--(${detailRef}!${dateCol}2:${dateCol}${lastDataRow}="🟩"))`
        };
    });

    ws2.addRow([]);
    ws2.addRow(["Instrumento", "Plantilla", ...dates]);

    instruments.forEach((inst, idx) => {
        const r = pctStartRow + idx;
        const c = 2 + idx;
        ws2.getCell(r, 1).value = inst;
        ws2.getCell(r, 2).value = { formula: `=$B$${c}` };
        dates.forEach((d, di) => {
            const col = 3 + di;
            ws2.getCell(r, col).value = {
                formula: `IF($B$${c}=0,"",${colLetter(col)}$${c}/$B$${c})`
            };
            ws2.getCell(r, col).numFmt = '0%';
        });
    });

    ws2.getCell(pctTotalRow, 1).value = "TOTAL GENERAL";
    ws2.getCell(pctTotalRow, 2).value = { formula: `=$B$${totalRowIndex}` };
    dates.forEach((d, di) => {
        const col = 3 + di;
        ws2.getCell(pctTotalRow, col).value = {
            formula: `IF($B$${totalRowIndex}=0,"",${colLetter(col)}$${totalRowIndex}/$B$${totalRowIndex})`
        };
        ws2.getCell(pctTotalRow, col).numFmt = '0%';
    });

    ws2.getColumn(1).width = 20;
    ws2.getColumn(2).width = 20;
    dates.forEach((_, i) => ws2.getColumn(3 + i).width = 12);

    if (dates.length > 0) {
        ws2.addConditionalFormatting({
            ref: `C${pctStartRow}:${colLetter(2 + dates.length)}${pctTotalRow}`,
            rules: [{
                type: 'colorScale',
                cfvo: [
                    { type: 'num', value: 0 },
                    { type: 'num', value: 0.5 },
                    { type: 'num', value: 1 }
                ],
                color: [
                    { argb: 'FFF8696B' },
                    { argb: 'FFFFEB84' },
                    { argb: 'FF63BE7B' }
                ],
                priority: 1
            }]
        });
    }
}

function addAfternoonPdfSections(doc, rows, firstPage) {
    const dates = afternoonDates();
    const sortedData = [...rows].sort(compareByInstrument);
    const instruments = Array.from(new Set(sortedData.map(d => d.instrument || "-"))).sort();

    const compactMargin = { left: PDF_MARGIN, right: PDF_MARGIN, top: PDF_MARGIN };
    const compactStyles = { fontSize: 6, cellPadding: 0.7, halign: 'center', textColor: 30, overflow: 'linebreak', ...PDF_LINE };
    const compactHead = { fillColor: [238, 238, 238], textColor: 30, fontStyle: 'bold', fontSize: 6 };

    const greensFor = (rowFilter, date) =>
        sortedData.filter(r => (!rowFilter || rowFilter(r)) && statusAfternoonEmoji(r, date) === '🟩').length;

    // --- Resumen Totales (página propia: recuentos + porcentajes debajo) ---
    if (!firstPage) doc.addPage('a4', 'landscape');

    const plantillaOf = inst => sortedData.filter(r => (r.instrument || '-') === inst).length;
    const summaryHead = ["Instrumento", "Plantilla", ...dates];

    doc.autoTable({
        head: [pdfTitleRow("Resumen Totales", 2 + dates.length), summaryHead],
        body: [
            ...instruments.map(inst => [
                inst,
                plantillaOf(inst),
                ...dates.map(d => greensFor(r => (r.instrument || '-') === inst, d))
            ]),
            ["TOTAL GENERAL", sortedData.length, ...dates.map(d => greensFor(null, d))]
        ],
        margin: compactMargin,
        tableWidth: 'auto',
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: { 0: { halign: 'left', cellWidth: 38 }, 1: { cellWidth: 26 } },
        didParseCell: pdfTotalStyle
    });

    doc.autoTable({
        head: [summaryHead],
        body: [
            ...instruments.map(inst => {
                const pl = plantillaOf(inst);
                return [
                    inst,
                    pl,
                    ...dates.map(d => {
                        const c = greensFor(r => (r.instrument || '-') === inst, d);
                        return pl === 0 ? '' : c / pl;
                    })
                ];
            }),
            ["TOTAL GENERAL",
                sortedData.length,
                ...dates.map(d => {
                    const c = greensFor(null, d);
                    return sortedData.length === 0 ? '' : c / sortedData.length;
                })
            ]
        ],
        startY: doc.lastAutoTable.finalY + 5,
        margin: compactMargin,
        tableWidth: 'auto',
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: { 0: { halign: 'left', cellWidth: 38 }, 1: { cellWidth: 26 } },
        didParseCell: (data) => {
            pdfTotalStyle(data);
            if (data.section === 'body' && data.column.index > 1 && typeof data.cell.raw === 'number') {
                data.cell.text = [Math.round(data.cell.raw * 100) + '%'];
                data.cell.styles.fillColor = pctRgb(data.cell.raw);
            }
        }
    });

    // --- Disponibilidad Detallada (página nueva) ---
    doc.addPage('a4', 'landscape');
    const pctColIndex = 2 + dates.length;

    doc.setFontSize(compactStyles.fontSize);
    let longestName = "Nombre";
    sortedData.forEach(row => {
        const n = row.full_name || '-';
        if (doc.getTextWidth(n) > doc.getTextWidth(longestName)) longestName = n;
    });
    const nameW = Math.ceil(doc.getTextWidth(longestName)) + 2.5;

    const longestDate = dates.reduce((a, d) => (d.length > a.length ? d : a), "");
    const minDateW = Math.ceil(doc.getTextWidth(longestDate)) + 2;

    const availPerDate = Math.floor((275 - (nameW + 14 + 16)) / Math.max(1, dates.length));
    const dateW = Math.max(minDateW, Math.min(20, availPerDate));

    // Márgenes izquierdo y derecho igualados: si el ancho total excede el útil,
    // se escalan proporcionalmente todas las columnas para que la tabla quepa.
    const layout = [
        [0, nameW],
        [1, 14],
        [pctColIndex, 16],
        ...dates.map((_, i) => [2 + i, dateW])
    ];
    const totalW = layout.reduce((s, [, w]) => s + w, 0);
    if (totalW > 275) {
        const k = 275 / totalW;
        layout.forEach(col => { col[1] = Math.max(3, Math.floor(col[1] * k * 100) / 100); });
    }

    const detailColumns = {};
    layout.forEach(([idx, w]) => {
        const base = (idx === 0 || idx === 1) ? { halign: 'left' } : {};
        detailColumns[idx] = { ...base, cellWidth: w };
    });

    const dateCount = dates.length;
    doc.autoTable({
        head: [
            pdfTitleRow("Disponibilidad Detallada", 3 + dates.length),
            ["Nombre", "Instrumento", ...dates, "% Disponibilidad"]
        ],
        body: sortedData.map(row => {
            const pct = dateCount > 0
                ? dates.filter(d => statusAfternoonEmoji(row, d) === '🟩').length / dateCount
                : '';
            return [
                row.full_name || '-',
                row.instrument || '-',
                ...dates.map(d => statusAfternoonEmoji(row, d)),
                pct
            ];
        }),
        margin: compactMargin,
        tableWidth: layout.reduce((s, [, w]) => s + w, 0),
        styles: compactStyles,
        headStyles: compactHead,
        columnStyles: detailColumns,
        didParseCell: (data) => {
            if (data.section !== 'body') return;
            const fill = AFTERNOON_EMOJI_FILL[data.cell.raw];
            if (fill) {
                data.cell.styles.fillColor = fill;
                data.cell.text = [''];
            } else if (data.column.index === pctColIndex && typeof data.cell.raw === 'number') {
                data.cell.text = [(data.cell.raw * 100).toFixed(2) + '%'];
                data.cell.styles.fillColor = pctRgb(data.cell.raw);
            }
        }
    });
}

function exportAfternoonCsv() {
    if (afternoonData.length === 0) {
        alert('No hay respuestas de ensayos de tarde para exportar.');
        return;
    }

    const dates = afternoonDates();
    const headers = ["Nombre", "Instrumento", ...dates, "% Disponibilidad"];
    const csvRows = [headers.join(',')];

    [...afternoonData].sort(compareByInstrument).forEach(row => {
        const chosen = splitAfternoonDates(row.available_dates);
        const pct = dates.length > 0 ? Math.round((chosen.filter(d => dates.includes(d)).length / dates.length) * 100) + '%' : '';
        const values = [
            `"${row.full_name || ''}"`,
            `"${row.instrument || ''}"`,
            ...dates.map(d => `"${chosen.includes(d) ? 'Sí' : '-'}"`),
            `"${pct}"`
        ];
        csvRows.push(values.join(','));
    });

    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", "respuestas_ensayos_tarde.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

async function exportAfternoonExcel() {
    if (afternoonData.length === 0) {
        alert('No hay respuestas de ensayos de tarde para exportar.');
        return;
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "OCGC";
    workbook.created = new Date();
    workbook.calcProperties = { fullCalcOnLoad: true };

    addAfternoonSheets(workbook, dedupeLatest(afternoonData));

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = PROGRAM_CONFIG.exportFileName.replace(/\.xlsx$/i, '') + '_ensayos_tarde.xlsx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

function exportAfternoonPdf() {
    if (afternoonData.length === 0) {
        alert('No hay respuestas de ensayos de tarde para exportar.');
        return;
    }
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert('No se pudo cargar el generador de PDF.');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    addAfternoonPdfSections(doc, dedupeLatest(afternoonData), true);
    doc.save(PROGRAM_CONFIG.exportFileName.replace(/\.xlsx$/i, '') + '_ensayos_tarde.pdf');
}

// =============================================================================
// Helpers de exportación compartidos (mismo formato que coro_infantil/admin.js)
// =============================================================================

function localDateStamp() {
    const now = new Date();
    return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
}

function downloadExportBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function exportTabularCsv(headers, rows, filename) {
    const escapeCsv = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [
        headers.map(escapeCsv).join(";"),
        ...rows.map((row) => row.map(escapeCsv).join(";"))
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    downloadExportBlob(blob, filename);
}

async function exportTabularExcel(sheetName, headers, rows, filename) {
    if (typeof ExcelJS === "undefined") return;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "OCGC";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(sheetName);
    sheet.addRow(headers);

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1A1E26" }
    };

    rows.forEach((row) => sheet.addRow(row));

    sheet.columns.forEach((column, index) => {
        const longest = Math.max(
            String(headers[index] || "").length,
            ...rows.map((row) => String(row[index] ?? "").length)
        );
        column.width = Math.min(Math.max(longest + 2, 12), 45);
    });

    sheet.views = [{ state: "frozen", ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    downloadExportBlob(
        new Blob([buffer], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        filename
    );
}

function exportTabularPdf({ title, head, body, columnStyles, filename }) {
    if (!window.jspdf) {
        alert("No se pudo cargar el generador de PDF.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

    doc.setFontSize(14);
    doc.text(title, 14, 14);
    doc.setFontSize(9);
    doc.text(`Generado el ${formatDateTime(new Date().toISOString())}`, 14, 20);

    doc.autoTable({
        startY: 24,
        head: [head],
        body,
        styles: { fontSize: 7, cellPadding: 1.5, overflow: "linebreak" },
        headStyles: { fillColor: [26, 30, 38], textColor: 255 },
        alternateRowStyles: { fillColor: [248, 249, 250] },
        columnStyles,
        margin: { left: 14, right: 14 }
    });

    doc.save(filename);
}

// =============================================================================
// Export Functions for Coro Infantil (CSV, Excel & PDF)
// =============================================================================

const CHILDREN_EXPORT_HEADERS = [
    "Fecha de inscripción",
    "Adulto responsable 1",
    "Parentesco 1",
    "Teléfono 1",
    "Email 1",
    "Adulto responsable 2",
    "Parentesco 2",
    "Teléfono 2",
    "Email 2",
    "Teléfono de emergencia",
    "Aspirante",
    "Fecha de nacimiento",
    "Edad",
    "Experiencia previa",
    "Estudios musicales",
    "Alergias / condiciones",
    "Franja de audición",
    "Disponibilidad de ensayos",
    "Autorización",
    "Protección de datos"
];

function childRowToExportArray(row) {
    return [
        formatDateTime(row.created_at),
        row.guardian_name || "",
        row.guardian_relationship || "",
        row.guardian_phone || "",
        row.guardian_email || "",
        row.guardian2_name || "",
        row.guardian2_relationship || "",
        row.guardian2_phone || "",
        row.guardian2_email || "",
        row.emergency_phone || "",
        row.child_name || "",
        formatBirthDate(row.birth_date),
        row.child_age ?? "",
        row.choir_experience ? "Sí" : "No",
        row.musical_background || "",
        row.medical_notes || "",
        row.audition_slot || "",
        row.rehearsal_availability || "",
        row.authorization_accepted ? "Sí" : "No",
        row.data_protection_accepted ? "Sí" : "No"
    ];
}

function exportChildrenCsv() {
    if (!displayedChildrenData.length) {
        alert('No hay inscripciones del Coro Infantil para exportar.');
        return;
    }
    exportTabularCsv(
        CHILDREN_EXPORT_HEADERS,
        displayedChildrenData.map(childRowToExportArray),
        `inscripciones_coro_infantil_${localDateStamp()}.csv`
    );
}

async function exportChildrenExcel() {
    if (!displayedChildrenData.length) {
        alert('No hay inscripciones del Coro Infantil para exportar.');
        return;
    }
    await exportTabularExcel(
        "Inscripciones",
        CHILDREN_EXPORT_HEADERS,
        displayedChildrenData.map(childRowToExportArray),
        `inscripciones_coro_infantil_${localDateStamp()}.xlsx`
    );
}

function exportChildrenPdf() {
    if (!displayedChildrenData.length) {
        alert('No hay inscripciones del Coro Infantil para exportar.');
        return;
    }
    exportTabularPdf({
        title: "Inscripciones · Coro Infantil OCGC (El Señor de los Anillos)",
        head: [
            "Fecha",
            "Adultos responsables",
            "Parentesco",
            "Teléfonos",
            "Emails",
            "Aspirante",
            "Nacimiento",
            "Edad",
            "Franja",
            "Ensayos"
        ],
        body: displayedChildrenData.map((row) => [
            formatDateTime(row.created_at),
            [row.guardian_name, row.guardian2_name].filter(Boolean).join("\n") || "-",
            [row.guardian_relationship, row.guardian2_relationship].filter(Boolean).join("\n") || "-",
            [row.guardian_phone, row.guardian2_phone].filter(Boolean).join("\n") || "-",
            [row.guardian_email, row.guardian2_email].filter(Boolean).join("\n") || "-",
            row.child_name || "-",
            formatBirthDate(row.birth_date),
            row.child_age ?? "-",
            row.audition_slot || "-",
            row.rehearsal_availability || "-"
        ]),
        columnStyles: {
            0: { cellWidth: 20 },
            1: { cellWidth: 40 },
            2: { cellWidth: 20 },
            3: { cellWidth: 26 },
            4: { cellWidth: 44 },
            5: { cellWidth: 36 },
            6: { cellWidth: 17 },
            7: { cellWidth: 10 },
            8: { cellWidth: 24 },
            9: { cellWidth: 28 }
        },
        filename: `inscripciones_coro_infantil_${localDateStamp()}.pdf`
    });
}

// =============================================================================
// Export Functions for Tenores y Bajos (CSV, Excel & PDF)
// =============================================================================

const TENORES_BAJOS_EXPORT_HEADERS = [
    "Fecha de inscripción",
    "Nombre y apellidos",
    "Correo electrónico",
    "Teléfono",
    "Registro vocal",
    "Experiencia previa en coro",
    "Compromiso de asistencia",
    "Justificación",
    "Observaciones",
    "Protección de datos"
];

function tenoresBajosRowToExportArray(row) {
    return [
        formatDateTime(row.created_at),
        row.full_name || "",
        row.email || "",
        row.phone || "",
        row.voice_type || "",
        row.previous_choir_experience ? "Sí" : "No",
        row.attendance_commitment ? "Sí" : "No",
        row.attendance_justification || "",
        row.comments || "",
        row.data_protection_accepted ? "Sí" : "No"
    ];
}

function exportTenoresBajosCsv() {
    if (!displayedTenoresBajosData.length) {
        alert('No hay inscripciones de Tenores y Bajos para exportar.');
        return;
    }
    exportTabularCsv(
        TENORES_BAJOS_EXPORT_HEADERS,
        displayedTenoresBajosData.map(tenoresBajosRowToExportArray),
        `inscripciones_tenores_bajos_${localDateStamp()}.csv`
    );
}

async function exportTenoresBajosExcel() {
    if (!displayedTenoresBajosData.length) {
        alert('No hay inscripciones de Tenores y Bajos para exportar.');
        return;
    }
    await exportTabularExcel(
        "Inscripciones",
        TENORES_BAJOS_EXPORT_HEADERS,
        displayedTenoresBajosData.map(tenoresBajosRowToExportArray),
        `inscripciones_tenores_bajos_${localDateStamp()}.xlsx`
    );
}

function exportTenoresBajosPdf() {
    if (!displayedTenoresBajosData.length) {
        alert('No hay inscripciones de Tenores y Bajos para exportar.');
        return;
    }
    exportTabularPdf({
        title: "Inscripciones · Tenores y Bajos OCGC (El Señor de los Anillos)",
        head: [
            "Fecha",
            "Nombre y apellidos",
            "Teléfono",
            "Correo",
            "Registro",
            "Exp.",
            "Compromiso",
            "Justificación",
            "Observaciones"
        ],
        body: displayedTenoresBajosData.map((row) => [
            formatDateTime(row.created_at),
            row.full_name || "-",
            row.phone || "-",
            row.email || "-",
            row.voice_type || "-",
            row.previous_choir_experience ? "Sí" : "No",
            row.attendance_commitment ? "Sí" : "No",
            row.attendance_justification || "-",
            row.comments || "-"
        ]),
        columnStyles: {
            0: { cellWidth: 22 },
            1: { cellWidth: 38 },
            2: { cellWidth: 24 },
            3: { cellWidth: 44 },
            4: { cellWidth: 18 },
            5: { cellWidth: 12 },
            6: { cellWidth: 19 },
            7: { cellWidth: 46 },
            8: { cellWidth: 46 }
        },
        filename: `inscripciones_tenores_bajos_${localDateStamp()}.pdf`
    });
}

// =============================================================================
// Pestañas dinámicas automáticas para formularios en FORMS_REGISTRY
// =============================================================================

const DYNAMIC_COLUMN_LABELS = {
    created_at: "Fecha",
    full_name: "Nombre y apellidos",
    email: "Correo",
    phone: "Teléfono",
    guardian_name: "Adulto responsable 1",
    guardian_dni: "DNI / NIE (adulto 1)",
    guardian_relationship: "Parentesco 1",
    guardian_phone: "Teléfono 1",
    guardian_email: "Correo 1",
    guardian2_name: "Adulto responsable 2",
    guardian2_dni: "DNI / NIE (adulto 2)",
    guardian2_relationship: "Parentesco 2",
    guardian2_phone: "Teléfono 2",
    guardian2_email: "Correo 2",
    emergency_phone: "Teléfono de emergencia",
    child_name: "Nombre del/de la menor",
    child_dni: "DNI / NIE (menor)",
    birth_date: "Nacimiento",
    child_age: "Edad",
    choir_experience: "Experiencia coral",
    choirs_participated: "Coros previos",
    music_school_student: "Centro musical",
    music_schools: "Centros musicales",
    medical_notes: "Notas médicas",
    other_observations: "Otras observaciones",
    authorization_accepted: "Autorización",
    data_protection_accepted: "Protección de datos"
};

function formatDynamicColumnLabel(col) {
    if (DYNAMIC_COLUMN_LABELS[col]) return DYNAMIC_COLUMN_LABELS[col];
    return col
        .replace(/_/g, ' ')
        .replace(/\b\w/g, ch => ch.toUpperCase());
}

function getDynamicColumns(rows) {
    const seen = new Set();
    (rows || []).forEach(row => {
        Object.keys(row || {}).forEach(key => {
            if (key !== 'id') seen.add(key);
        });
    });
    const cols = Array.from(seen);
    cols.sort((a, b) => {
        if (a === 'created_at') return -1;
        if (b === 'created_at') return 1;
        return 0;
    });
    return cols;
}

function formatDynamicCellValue(col, val) {
    if (val === null || val === undefined || val === '') return '-';
    if (typeof val === 'boolean') return val ? 'Sí' : 'No';
    if (col === 'created_at') return formatDateTime(val);
    if (col === 'birth_date') return formatBirthDate(val);
    if (Array.isArray(val)) return val.join(', ');
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
}

function applyDynamicFormFilters(slug) {
    const state = dynamicFormsState[slug];
    if (!state) return;
    const search = (state.searchEl?.value || '').trim().toLowerCase();

    state.displayed = !search
        ? [...state.data]
        : state.data.filter(row =>
            Object.values(row || {})
                .filter(v => v !== null && v !== undefined)
                .map(v => (typeof v === 'object' ? JSON.stringify(v) : String(v)))
                .join(' ')
                .toLowerCase()
                .includes(search)
        );

    renderDynamicFormTable(slug);
    updateHeaderCounts();
}

function renderDynamicFormTable(slug) {
    const state = dynamicFormsState[slug];
    if (!state || !state.tableHeadEl || !state.tableBodyEl) return;

    const cols = getDynamicColumns(state.data);
    if (cols.length === 0) {
        state.tableHeadEl.innerHTML = '<tr><th>Fecha</th><th>Estado</th></tr>';
        state.tableBodyEl.innerHTML = `<tr><td colspan="2" style="text-align:center; padding: 30px; color: #64748b;">
            Todavía no hay respuestas registradas en ${escapeHtml(state.form.title)}.
        </td></tr>`;
        if (state.footerEl) state.footerEl.textContent = '';
        return;
    }

    state.tableHeadEl.innerHTML = `<tr>${cols.map(c => `<th>${escapeHtml(formatDynamicColumnLabel(c))}</th>`).join('')}<th></th></tr>`;

    if (state.displayed.length === 0) {
        state.tableBodyEl.innerHTML = `<tr><td colspan="${cols.length + 1}" style="text-align:center; padding: 30px; color: #64748b;">
            Ninguna respuesta coincide con el filtro de búsqueda.
        </td></tr>`;
        if (state.footerEl) state.footerEl.textContent = `Mostrando 0 de ${state.data.length} respuestas.`;
        return;
    }

    state.tableBodyEl.innerHTML = state.displayed.map(row => {
        const cells = cols.map(col => {
            const val = row[col];
            if (typeof val === 'boolean') return `<td>${badge(val)}</td>`;
            if (col === 'created_at' || col === 'birth_date') {
                return `<td>${escapeHtml(formatDynamicCellValue(col, val))}</td>`;
            }
            return shortCell(formatDynamicCellValue(col, val) === '-' ? '' : formatDynamicCellValue(col, val));
        }).join('');
        return `<tr data-id="${escapeHtml(row.id)}">${cells}<td><button type="button" class="btn btn-secondary btn-dyn-detail" data-id="${escapeHtml(row.id)}" style="padding: 4px 10px; font-size: 0.82rem;">Ver</button></td></tr>`;
    }).join('');

    if (state.footerEl) {
        state.footerEl.textContent = `Mostrando ${state.displayed.length} de ${state.data.length} respuestas registradas.`;
    }
}

function openDynamicFormDetail(slug, id) {
    const state = dynamicFormsState[slug];
    const row = state?.data?.find(item => String(item.id) === String(id));
    if (!row || !detailBody || !detailModal) return;

    const cols = getDynamicColumns([row]);
    detailBody.innerHTML = cols.map(col => `
        <dt>${escapeHtml(formatDynamicColumnLabel(col))}</dt>
        <dd>${escapeHtml(formatDynamicCellValue(col, row[col]))}</dd>
    `).join('');

    detailModal.classList.remove('hidden');
}

function exportDynamicFormCsv(slug) {
    const state = dynamicFormsState[slug];
    if (!state || !state.displayed.length) {
        alert('No hay respuestas para exportar en esta sección.');
        return;
    }
    const cols = getDynamicColumns(state.displayed);
    const headers = cols.map(formatDynamicColumnLabel);
    const rows = state.displayed.map(row => cols.map(col => formatDynamicCellValue(col, row[col])));
    exportTabularCsv(headers, rows, `${slug}_${localDateStamp()}.csv`);
}

async function exportDynamicFormExcel(slug) {
    const state = dynamicFormsState[slug];
    if (!state || !state.displayed.length) {
        alert('No hay respuestas para exportar en esta sección.');
        return;
    }
    const cols = getDynamicColumns(state.displayed);
    const headers = cols.map(formatDynamicColumnLabel);
    const rows = state.displayed.map(row => cols.map(col => formatDynamicCellValue(col, row[col])));
    await exportTabularExcel(state.form.title.slice(0, 31), headers, rows, `${slug}_${localDateStamp()}.xlsx`);
}

function exportDynamicFormPdf(slug) {
    const state = dynamicFormsState[slug];
    if (!state || !state.displayed.length) {
        alert('No hay respuestas para exportar en esta sección.');
        return;
    }
    const cols = getDynamicColumns(state.displayed).slice(0, 9);
    const head = cols.map(formatDynamicColumnLabel);
    const body = state.displayed.map(row => cols.map(col => formatDynamicCellValue(col, row[col])));
    exportTabularPdf({
        title: `Respuestas · ${state.form.title}`,
        head,
        body,
        columnStyles: {},
        filename: `${slug}_${localDateStamp()}.pdf`
    });
}

function buildRawDbCsv(rows) {
    const cols = Array.from(
        rows.reduce((set, row) => {
            Object.keys(row || {}).forEach(k => set.add(k));
            return set;
        }, new Set())
    );
    const escapeField = (val) => {
        if (val === null || val === undefined) return '';
        const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
        if (/[",\r\n]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    };
    const lines = [
        cols.join(','),
        ...rows.map(row => cols.map(c => escapeField(row[c])).join(','))
    ];
    return lines.join('\r\n');
}

const confirmPurgeModal = document.getElementById('confirmPurgeModal');
const confirmPurgeFile = document.getElementById('confirmPurgeFile');
const confirmPurgeCount = document.getElementById('confirmPurgeCount');
const confirmPurgeDb = document.getElementById('confirmPurgeDb');
const confirmPurgeAccept = document.getElementById('confirmPurgeAccept');
const confirmPurgeCancel = document.getElementById('confirmPurgeCancel');
const confirmPurgeClose = document.getElementById('confirmPurgeClose');

function openPurgeConfirmationModal({ filename, count, dbLabel }) {
    if (!confirmPurgeModal) {
        return Promise.resolve(
            confirm(`Se ha descargado "${filename}" con ${count} registro(s). ¿Deseas eliminarlos de ${dbLabel}?`)
        );
    }

    if (confirmPurgeFile) confirmPurgeFile.textContent = filename;
    if (confirmPurgeCount) confirmPurgeCount.textContent = `${count} registro(s)`;
    if (confirmPurgeDb) confirmPurgeDb.textContent = dbLabel;

    confirmPurgeModal.classList.remove('hidden');

    return new Promise((resolve) => {
        const cleanup = (result) => {
            confirmPurgeModal.classList.add('hidden');
            confirmPurgeAccept?.removeEventListener('click', onAccept);
            confirmPurgeCancel?.removeEventListener('click', onCancel);
            confirmPurgeClose?.removeEventListener('click', onCancel);
            confirmPurgeModal.removeEventListener('click', onOverlay);
            document.removeEventListener('keydown', onKeyDown);
            resolve(result);
        };
        const onAccept = () => cleanup(true);
        const onCancel = () => cleanup(false);
        const onOverlay = (e) => {
            if (e.target === confirmPurgeModal) cleanup(false);
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') cleanup(false);
        };

        confirmPurgeAccept?.addEventListener('click', onAccept);
        confirmPurgeCancel?.addEventListener('click', onCancel);
        confirmPurgeClose?.addEventListener('click', onCancel);
        confirmPurgeModal.addEventListener('click', onOverlay);
        document.addEventListener('keydown', onKeyDown);
    });
}

async function exportAndPurgeDynamicFormCsv(slug) {
    const state = dynamicFormsState[slug];
    if (!state || !state.displayed.length) {
        alert('No hay registros disponibles para exportar y purgar.');
        return;
    }

    const rowsToProcess = [...state.displayed];
    const ids = rowsToProcess.map(r => r.id).filter(Boolean);
    if (!ids.length) {
        alert('Los registros seleccionados no tienen identificador para poder purgarse.');
        return;
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `backup_${slug}_${stamp}.csv`;
    const csvContent = buildRawDbCsv(rowsToProcess);
    downloadExportBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), filename);

    // Dar un respiro para que el navegador inicie la descarga antes del diálogo
    await new Promise(r => setTimeout(r, 250));

    const dbTarget = formSettingsMap[slug]?.db_target || getFormTarget(slug);
    const dbLabel = dbTarget === 'local' ? 'Local (Servidor propio)' : 'Nube (Cloud)';
    const confirmed = await openPurgeConfirmationModal({
        filename,
        count: ids.length,
        dbLabel
    });
    if (!confirmed) return;

    const btn = document.getElementById(`dynExportPurge_${slug}`);
    if (btn) btn.disabled = true;

    try {
        const client = adminClientForSlug(slug);
        for (let i = 0; i < ids.length; i += 100) {
            const chunk = ids.slice(i, i + 100);
            const { error } = await client
                .from(state.form.table)
                .delete()
                .in('id', chunk);
            if (error) throw error;
        }

        const purgedSet = new Set(ids.map(String));
        state.data = state.data.filter(r => !purgedSet.has(String(r.id)));
        state.displayed = state.displayed.filter(r => !purgedSet.has(String(r.id)));

        renderDynamicFormTable(slug);
        renderFormsControlView();
        updateHeaderCounts();
    } catch (err) {
        console.error(`Error purgando registros de ${slug}:`, err);
        alert(`Error al eliminar los registros: ${err.message}. Tus datos siguen a salvo en el CSV descargado.`);
    } finally {
        if (btn) btn.disabled = false;
    }
}

// =============================================================================
// CENSO DE MIEMBROS — Vista y filtros
// =============================================================================

function populateCensoAgrupacionFilter() {
    if (!censoFilterAgrupacion) return;
    const current = censoFilterAgrupacion.value;
    const names = new Set();
    censoData.forEach(row => {
        [row.agrupacion_1, row.agrupacion_2, row.agrupacion_3, row.agrupacion]
            .filter(Boolean)
            .forEach(name => names.add(String(name)));
    });
    const options = ['<option value="">Agrupación (Todas)</option>']
        .concat(Array.from(names).sort().map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`));
    censoFilterAgrupacion.innerHTML = options.join('');
    if (current && names.has(current)) censoFilterAgrupacion.value = current;
}

function rowMatchesAgrupacion(row, agrupacion) {
    if (!agrupacion) return true;
    return [row.agrupacion_1, row.agrupacion_2, row.agrupacion_3, row.agrupacion]
        .filter(Boolean)
        .some(name => String(name) === agrupacion);
}

function renderCensoView() {
    if (!censoBody) return;

    const search = (censoSearchInput?.value || '').trim().toLowerCase();
    const agrupacion = censoFilterAgrupacion?.value || '';

    displayedCensoData = censoData.filter(row => {
        if (!rowMatchesAgrupacion(row, agrupacion)) return false;
        if (search) {
            const haystack = [
                row.full_name, row.first_name, row.surname, row.username,
                row.dni, row.email, row.phone, row.municipio,
                row.agrupacion_1, row.seccion_1,
                row.agrupacion_2, row.seccion_2,
                row.agrupacion_3, row.seccion_3,
                row.invite_code, row.agrupacion, row.instrumento_cuerda
            ].filter(Boolean).join(' ').toLowerCase();
            if (!haystack.includes(search)) return false;
        }
        return true;
    });

    if (displayedCensoData.length === 0) {
        censoBody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 30px; color: #64748b;">
            ${censoData.length ? 'Ningún miembro coincide con los filtros aplicados.' : 'Todavía no hay miembros registrados en el censo.'}
        </td></tr>`;
        if (censoFooter) censoFooter.textContent = '';
        updateHeaderCounts();
        return;
    }

    censoBody.innerHTML = displayedCensoData.map(row => {
        const estado = row.status === 'activo'
            ? '<span class="badge badge-yes">Activo</span>'
            : row.status === 'baja'
                ? '<span class="badge badge-no">Baja</span>'
                : '<span class="badge">Pendiente</span>';
        return `
        <tr>
            <td>${escapeHtml(formatDateTime(row.created_at))}</td>
            <td><strong>${escapeHtml(row.full_name || '-')}</strong></td>
            <td>${escapeHtml(row.username || '-')}</td>
            <td>${escapeHtml(row.dni || '-')}</td>
            <td>${escapeHtml(row.phone || '-')}</td>
            <td>${escapeHtml(row.email || '-')}</td>
            ${stackedCell([row.agrupacion_1, row.agrupacion_2, row.agrupacion_3].filter(Boolean), row.agrupacion || '-')}
            ${stackedCell([row.seccion_1, row.seccion_2, row.seccion_3].filter(Boolean), row.instrumento_cuerda || '-')}
            <td>${estado}</td>
            <td style="font-size:0.78rem; color:#94a3b8;">${escapeHtml(row.invite_code || row.registered_via_token || row.registered_via_invite || '-')}</td>
        </tr>`;
    }).join('');

    if (censoFooter) {
        censoFooter.textContent = `Mostrando ${displayedCensoData.length} de ${censoData.length} miembros registrados.`;
    }
    updateHeaderCounts();
}

if (censoSearchInput) censoSearchInput.addEventListener('input', renderCensoView);
if (censoFilterAgrupacion) censoFilterAgrupacion.addEventListener('change', renderCensoView);

// =============================================================================
// EXPORTACIÓN — Censo de Miembros (CSV y Excel)
// =============================================================================

function exportCensoCsv() {
    if (censoData.length === 0) {
        alert('No hay miembros en el censo para exportar.');
        return;
    }

    const headers = [
        'Fecha Alta', 'Nombre completo', 'Usuario', 'DNI', 'Teléfono', 'Email',
        'Agrupación 1', 'Sección 1', 'Agrupación 2', 'Sección 2',
        'Agrupación 3', 'Sección 3', 'Isla', 'Municipio', 'Estado', 'Invitación'
    ];

    const dataToExport = displayedCensoData.length > 0 ? displayedCensoData : censoData;
    const rows = [headers.join(',')];

    dataToExport.forEach(row => {
        const values = [
            `"${formatDateTime(row.created_at)}"`,
            `"${(row.full_name || '').replace(/"/g, '""')}"`,
            `"${row.username || ''}"`,
            `"${row.dni || ''}"`,
            `"${row.phone || ''}"`,
            `"${row.email || ''}"`,
            `"${row.agrupacion_1 || row.agrupacion || ''}"`,
            `"${row.seccion_1 || row.instrumento_cuerda || ''}"`,
            `"${row.agrupacion_2 || ''}"`,
            `"${row.seccion_2 || ''}"`,
            `"${row.agrupacion_3 || ''}"`,
            `"${row.seccion_3 || ''}"`,
            `"${row.isla || ''}"`,
            `"${row.municipio || row.city || ''}"`,
            `"${row.status || ''}"`,
            `"${row.invite_code || row.registered_via_token || ''}"`
        ];
        rows.push(values.join(','));
    });

    const csvContent = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    link.download = `censo_miembros_ocgc_${dateStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

async function exportCensoExcel() {
    if (censoData.length === 0) {
        alert('No hay miembros en el censo para exportar.');
        return;
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'OCGC';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Censo de Miembros OCGC');
    const headers = [
        'Fecha Alta', 'Nombre completo', 'Usuario', 'DNI', 'Teléfono', 'Email',
        'Agrupación 1', 'Sección 1', 'Agrupación 2', 'Sección 2',
        'Agrupación 3', 'Sección 3', 'Isla', 'Municipio', 'Estado', 'Invitación'
    ];

    const headRow = sheet.addRow(headers);
    headRow.font = { bold: true };
    headRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEFEFEF' }
    };

    const dataToExport = displayedCensoData.length > 0 ? displayedCensoData : censoData;

    dataToExport.forEach(row => {
        sheet.addRow([
            formatDateTime(row.created_at),
            row.full_name || '',
            row.username || '',
            row.dni || '',
            row.phone || '',
            row.email || '',
            row.agrupacion_1 || row.agrupacion || '',
            row.seccion_1 || row.instrumento_cuerda || '',
            row.agrupacion_2 || '',
            row.seccion_2 || '',
            row.agrupacion_3 || '',
            row.seccion_3 || '',
            row.isla || '',
            row.municipio || row.city || '',
            row.status || '',
            row.invite_code || row.registered_via_token || ''
        ]);
    });

    sheet.columns.forEach((col, idx) => {
        let maxLen = headers[idx] ? headers[idx].length : 12;
        col.eachCell({ includeEmpty: true }, cell => {
            const val = cell.value ? String(cell.value) : '';
            if (val.length > maxLen) maxLen = Math.min(val.length, 40);
        });
        col.width = Math.max(maxLen + 3, 12);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    link.download = `censo_miembros_ocgc_${dateStr}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

// =============================================================================
// MODAL DE TOKENS — openTokensModal / closeTokensModal / loadModalTokens
// =============================================================================

async function openTokensModal(slug) {
    if (!tokensModal) return;
    const form = FORMS_REGISTRY.find(f => f.slug === slug);
    const setting = formSettingsMap[slug] || {};
    const dbTarget = setting.db_target || form?.target || 'cloud';

    if (dbTarget === 'local' && hasSeparateLocalDb) {
        const dbHealth = await checkDatabaseAvailability('local', { force: true });
        if (!dbHealth.available) {
            localDbAvailable = false;
            await checkLocalAdminStatus();
            renderFormsControlView();
            alert(`No se pueden gestionar los enlaces de "${form?.title || slug}" porque el servidor propio (Local) no está disponible en este momento.`);
            return;
        }
    }

    activeTokensSlug = slug;
    const accessType = setting.access_type || form?.defaultAccessType || 'public';

    // El alta por invitación se gestiona en la pestaña de invitaciones.
    if (accessType === 'invite') {
        closeTokensModal();
        setSection('invitaciones');
        return;
    }

    if (tokensModalTitle) {
        if (accessType === 'group') {
            tokensModalTitle.textContent = `👥 Enlace de WhatsApp — ${form ? form.title : slug}`;
        } else if (accessType === 'token') {
            tokensModalTitle.textContent = `👤 Invitaciones Nominales — ${form ? form.title : slug}`;
        } else {
            tokensModalTitle.textContent = `🌐 Acceso Público — ${form ? form.title : slug}`;
        }
    }

    // Mostrar únicamente el bloque correspondiente al modo de acceso
    if (blockGroupTokens) blockGroupTokens.classList.toggle('hidden', accessType !== 'group');
    if (blockNominalTokens) blockNominalTokens.classList.toggle('hidden', accessType !== 'token');
    if (blockPublicNotice) blockPublicNotice.classList.toggle('hidden', accessType !== 'public');

    tokensModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    // Render skeleton while loading
    if (nominalTokensBody) {
        nominalTokensBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:20px; color:#94a3b8;">Cargando tokens…</td></tr>`;
    }
    if (groupTokenBadge) groupTokenBadge.textContent = '…';

    await loadModalTokens(slug);
}

function closeTokensModal() {
    if (!tokensModal) return;
    tokensModal.classList.add('hidden');
    document.body.style.overflow = '';
    activeTokensSlug = null;
    currentModalTokens = [];
}

async function loadModalTokens(slug) {
    try {
        currentModalTokens = await fetchTokensForForm(slug, adminClientForSlug(slug));
        const activeGrp = currentModalTokens.find(t => t.token_type === 'group' && t.is_active);
        if (activeGrp) {
            groupTokensMap[slug] = activeGrp;
        } else {
            delete groupTokensMap[slug];
        }
        renderModalTokensUI();
        renderFormsControlView();
    } catch (err) {
        console.error('Error cargando tokens:', err);
        if (nominalTokensBody) {
            nominalTokensBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#ef4444;padding:20px;">Error al cargar los tokens: ${escapeHtml(err.message)}</td></tr>`;
        }
    }
}

function renderModalTokensUI() {
    const basePath = window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/') + 1);
    const origin = window.location.origin;
    const form = FORMS_REGISTRY.find(f => f.slug === activeTokensSlug);
    const formHref = form ? form.href : (activeTokensSlug + '/index.html');
    const setting = formSettingsMap[activeTokensSlug] || {};
    const accessType = setting.access_type || form?.defaultAccessType || 'public';

    // Mostrar únicamente el bloque correspondiente al modo de acceso
    if (blockGroupTokens) blockGroupTokens.classList.toggle('hidden', accessType !== 'group');
    if (blockNominalTokens) blockNominalTokens.classList.toggle('hidden', accessType !== 'token');
    if (blockPublicNotice) blockPublicNotice.classList.toggle('hidden', accessType !== 'public');

    const groupTokens = currentModalTokens.filter(t => t.token_type === 'group');
    const nominalTokens = currentModalTokens.filter(t => t.token_type === 'nominal');

    // ---- Bloque TOKEN DE GRUPO ----
    const groupToken = groupTokens[0] || null;

    if (groupTokenBadge) {
        groupTokenBadge.textContent = groupToken
            ? (groupToken.is_active ? '● Activo' : '○ Inactivo')
            : '— Sin token';
        groupTokenBadge.style.cssText = groupToken
            ? (groupToken.is_active
                ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0;border-radius:12px;padding:3px 10px;font-size:0.8rem;font-weight:600;'
                : 'background:#fef9c3;color:#854d0e;border:1px solid #fef08a;border-radius:12px;padding:3px 10px;font-size:0.8rem;font-weight:600;')
            : 'background:#f1f5f9;color:#94a3b8;border:1px solid #e2e8f0;border-radius:12px;padding:3px 10px;font-size:0.8rem;font-weight:600;';
    }

    if (groupTokenActiveBox && groupTokenEmptyBox) {
        if (groupToken) {
            groupTokenActiveBox.classList.remove('hidden');
            groupTokenEmptyBox.classList.add('hidden');

            const groupUrl = `${origin}${basePath}${formHref}?t=${groupToken.token}`;
            if (groupTokenUrlInput) groupTokenUrlInput.value = groupUrl;
            if (groupTokenUsageCount) {
                groupTokenUsageCount.textContent = `Usos: ${groupToken.usage_count || 0}`;
            }
            if (btnToggleGroupToken) {
                btnToggleGroupToken.textContent = groupToken.is_active ? '⏸ Desactivar' : '▶ Activar';
                btnToggleGroupToken.style.cssText = groupToken.is_active
                    ? 'background:#fef9c3;color:#854d0e;border:1px solid #fef08a;'
                    : 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0;';
                btnToggleGroupToken.dataset.tokenId = groupToken.id;
                btnToggleGroupToken.dataset.isActive = groupToken.is_active ? '1' : '0';
            }
            if (btnRegenerateGroupToken) {
                btnRegenerateGroupToken.dataset.tokenId = groupToken.id;
            }
        } else {
            groupTokenActiveBox.classList.add('hidden');
            groupTokenEmptyBox.classList.remove('hidden');
        }
    }

    // ---- Bloque TOKENS NOMINALES ----
    if (!nominalTokensBody) return;

    if (nominalTokens.length === 0) {
        nominalTokensBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:16px;color:#94a3b8;">No hay invitaciones nominales creadas aún.</td></tr>`;
        return;
    }

    nominalTokensBody.innerHTML = nominalTokens.map(tok => {
        const url = `${origin}${basePath}${formHref}?t=${tok.token}`;
        const statusBadge = tok.is_used
            ? '<span style="background:#fef9c3;color:#854d0e;border-radius:10px;padding:2px 8px;font-size:0.75rem;">Usado</span>'
            : tok.is_active
                ? '<span style="background:#dcfce7;color:#15803d;border-radius:10px;padding:2px 8px;font-size:0.75rem;">Activo</span>'
                : '<span style="background:#fee2e2;color:#991b1b;border-radius:10px;padding:2px 8px;font-size:0.75rem;">Inactivo</span>';
        return `
            <tr>
                <td><strong>${escapeHtml(tok.recipient_name || '—')}</strong></td>
                <td style="font-size:0.78rem;color:#64748b;">${escapeHtml(tok.description || '—')}</td>
                <td>${statusBadge}</td>
                <td style="font-size:0.75rem;color:#94a3b8;">${tok.usage_count || 0}</td>
                <td style="font-size:0.75rem;color:#94a3b8;">${formatDateTime(tok.created_at)}</td>
                <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary nom-copy-btn" data-url="${escapeHtml(url)}" style="padding:3px 8px;font-size:0.75rem;">Copiar</button>
                        <button type="button" class="btn btn-secondary nom-toggle-btn" data-token-id="${tok.id}" data-is-active="${tok.is_active ? '1' : '0'}" style="padding:3px 8px;font-size:0.75rem;">${tok.is_active ? 'Desactivar' : 'Activar'}</button>
                        <button type="button" class="btn btn-secondary nom-delete-btn" data-token-id="${tok.id}" data-name="${escapeHtml(tok.recipient_name || tok.token)}" style="padding:3px 8px;font-size:0.75rem;color:#ef4444;border-color:#ef4444;">Eliminar</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// ---- Event Listeners del Modal ----

if (tokensModalClose) {
    tokensModalClose.addEventListener('click', closeTokensModal);
}
if (tokensModal) {
    tokensModal.addEventListener('click', (e) => {
        if (e.target === tokensModal) closeTokensModal();
    });
}
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && tokensModal && !tokensModal.classList.contains('hidden')) {
        closeTokensModal();
    }
});

// Copiar URL del token de grupo
if (btnCopyGroupToken) {
    btnCopyGroupToken.addEventListener('click', () => {
        const url = groupTokenUrlInput?.value;
        if (!url) return;
        navigator.clipboard.writeText(url).then(() => {
            const orig = btnCopyGroupToken.textContent;
            btnCopyGroupToken.textContent = '¡Copiado!';
            btnCopyGroupToken.style.background = '#dcfce7';
            setTimeout(() => {
                btnCopyGroupToken.textContent = orig;
                btnCopyGroupToken.style.background = '';
            }, 2000);
        });
    });
}

// Toggle activo/inactivo del token de grupo
async function replicateTokenToCloud(slug, action) {
    if (!hasSeparateLocalDb) return;
    const target = formSettingsMap[slug]?.db_target || getFormTarget(slug);
    if (target !== 'local') return;
    try {
        await action(supabase);
    } catch (err) {
        console.warn(`No se pudo replicar token de "${slug}" en Cloud (respaldo):`, err?.message || err);
    }
}

if (btnToggleGroupToken) {
    btnToggleGroupToken.addEventListener('click', async () => {
        const tokenId = btnToggleGroupToken.dataset.tokenId;
        const isActive = btnToggleGroupToken.dataset.isActive === '1';
        btnToggleGroupToken.disabled = true;
        try {
            const updated = await toggleTokenActive(tokenId, !isActive, adminClientForSlug(activeTokensSlug));
            if (updated?.token) {
                await replicateTokenToCloud(activeTokensSlug, (c) =>
                    c.from('form_tokens').update({ is_active: !isActive }).eq('form_slug', activeTokensSlug).eq('token', updated.token)
                );
            }
            await loadModalTokens(activeTokensSlug);
        } catch (err) {
            alert('Error al cambiar estado del token: ' + err.message);
        } finally {
            btnToggleGroupToken.disabled = false;
        }
    });
}

// Regenerar token de grupo (elimina el actual y crea uno nuevo)
if (btnRegenerateGroupToken) {
    btnRegenerateGroupToken.addEventListener('click', async () => {
        if (!confirm('¿Regenerar el token de grupo? El enlace anterior dejará de funcionar.')) return;
        const tokenId = btnRegenerateGroupToken.dataset.tokenId;
        const oldToken = currentModalTokens.find(t => String(t.id) === String(tokenId))?.token;
        btnRegenerateGroupToken.disabled = true;
        try {
            const client = adminClientForSlug(activeTokensSlug);
            await deleteFormToken(tokenId, client);
            const created = await createFormToken({ form_slug: activeTokensSlug, token_type: 'group' }, client);
            await replicateTokenToCloud(activeTokensSlug, async (c) => {
                if (oldToken) {
                    await c.from('form_tokens').delete().eq('form_slug', activeTokensSlug).eq('token', oldToken);
                }
                if (created?.token) {
                    await createFormToken({
                        form_slug: activeTokensSlug,
                        token_type: 'group',
                        custom_token: created.token
                    }, c);
                }
            });
            await loadModalTokens(activeTokensSlug);
        } catch (err) {
            alert('Error al regenerar token: ' + err.message);
        } finally {
            btnRegenerateGroupToken.disabled = false;
        }
    });
}

// Crear token de grupo (cuando no existe ninguno)
if (btnCreateGroupToken) {
    btnCreateGroupToken.addEventListener('click', async () => {
        btnCreateGroupToken.disabled = true;
        try {
            const created = await createFormToken({ form_slug: activeTokensSlug, token_type: 'group' }, adminClientForSlug(activeTokensSlug));
            if (created?.token) {
                await replicateTokenToCloud(activeTokensSlug, (c) =>
                    createFormToken({
                        form_slug: activeTokensSlug,
                        token_type: 'group',
                        custom_token: created.token
                    }, c)
                );
            }
            await loadModalTokens(activeTokensSlug);
        } catch (err) {
            alert('Error al crear token de grupo: ' + err.message);
        } finally {
            btnCreateGroupToken.disabled = false;
        }
    });
}

// Crear token nominal
if (createNominalTokenForm) {
    createNominalTokenForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = nominalRecipientInput?.value?.trim();
        const desc = nominalDescInput?.value?.trim() || null;
        if (!name) {
            alert('Introduce el nombre del destinatario.');
            return;
        }
        const submitBtn = createNominalTokenForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
            const created = await createFormToken({
                form_slug: activeTokensSlug,
                token_type: 'nominal',
                recipient_name: name,
                description: desc
            }, adminClientForSlug(activeTokensSlug));
            if (created?.token) {
                await replicateTokenToCloud(activeTokensSlug, (c) =>
                    createFormToken({
                        form_slug: activeTokensSlug,
                        token_type: 'nominal',
                        recipient_name: name,
                        description: desc,
                        custom_token: created.token
                    }, c)
                );
            }
            if (nominalRecipientInput) nominalRecipientInput.value = '';
            if (nominalDescInput) nominalDescInput.value = '';
            await loadModalTokens(activeTokensSlug);
        } catch (err) {
            alert('Error al crear invitación: ' + err.message);
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}

// Acciones delegadas en la tabla de tokens nominales (copiar, toggle, eliminar)
if (nominalTokensBody) {
    nominalTokensBody.addEventListener('click', async (e) => {
        const copyBtn = e.target.closest('.nom-copy-btn');
        if (copyBtn) {
            const url = copyBtn.dataset.url;
            navigator.clipboard.writeText(url).then(() => {
                const orig = copyBtn.textContent;
                copyBtn.textContent = '¡Copiado!';
                copyBtn.style.background = '#dcfce7';
                setTimeout(() => {
                    copyBtn.textContent = orig;
                    copyBtn.style.background = '';
                }, 2000);
            });
            return;
        }

        const toggleBtn = e.target.closest('.nom-toggle-btn');
        if (toggleBtn) {
            const tokenId = toggleBtn.dataset.tokenId;
            const isActive = toggleBtn.dataset.isActive === '1';
            toggleBtn.disabled = true;
            try {
                await toggleTokenActive(tokenId, !isActive, adminClientForSlug(activeTokensSlug));
                await loadModalTokens(activeTokensSlug);
            } catch (err) {
                alert('Error al cambiar estado: ' + err.message);
            } finally {
                toggleBtn.disabled = false;
            }
            return;
        }

        const deleteBtn = e.target.closest('.nom-delete-btn');
        if (deleteBtn) {
            const tokenId = deleteBtn.dataset.tokenId;
            const name = deleteBtn.dataset.name;
            if (!confirm(`¿Eliminar la invitación de "${name}"? Esta acción no se puede deshacer.`)) return;
            deleteBtn.disabled = true;
            try {
                await deleteFormToken(tokenId, adminClientForSlug(activeTokensSlug));
                await loadModalTokens(activeTokensSlug);
            } catch (err) {
                alert('Error al eliminar: ' + err.message);
            } finally {
                deleteBtn.disabled = false;
            }
        }
    });
}

initInvitacionesAdmin(supabase);

// =============================================================================
// Envíos Programados de Exportaciones (CRUD)
// =============================================================================

const seForm = document.getElementById('scheduledExportForm');
const seFormHeading = document.getElementById('seFormHeading');
const seEditId = document.getElementById('seEditId');
const seEditTarget = document.getElementById('seEditTarget');
const seFormSlug = document.getElementById('seFormSlug');
const seSendAt = document.getElementById('seSendAt');
const seUseCloseAtBtn = document.getElementById('seUseCloseAtBtn');
const seSubject = document.getElementById('seSubject');
const seToEmails = document.getElementById('seToEmails');
const seCcEmails = document.getElementById('seCcEmails');
const seFormError = document.getElementById('seFormError');
const seSubmitBtn = document.getElementById('seSubmitBtn');
const seCancelEditBtn = document.getElementById('seCancelEditBtn');
const seRefreshBtn = document.getElementById('seRefreshBtn');
const seFilterForm = document.getElementById('seFilterForm');
const seFilterStatus = document.getElementById('seFilterStatus');
const scheduledExportsBody = document.getElementById('scheduledExportsBody');
const scheduledExportsFooter = document.getElementById('scheduledExportsFooter');

function getSelectableExportForms() {
    const seen = new Set();
    const list = [];

    FORMS_REGISTRY.forEach((f) => {
        seen.add(f.slug);
        list.push(resolveExportTargetMeta(f.slug, FORMS_REGISTRY, formSettingsMap));
    });

    Object.keys(formSettingsMap || {}).forEach((slug) => {
        if (!seen.has(slug)) {
            seen.add(slug);
            list.push(resolveExportTargetMeta(slug, FORMS_REGISTRY, formSettingsMap));
        }
    });

    return list;
}

function populateScheduledExportFormOptions() {
    const items = getSelectableExportForms();

    if (seFormSlug) {
        const currentVal = seFormSlug.value;
        seFormSlug.innerHTML = items.map((item) => {
            const targetTag = item.dbTarget === 'local' ? '🖥️ Local' : '☁️ Nube';
            return `<option value="${escapeHtml(item.slug)}">${escapeHtml(item.title)} (${targetTag} · ${escapeHtml(item.tableName)})</option>`;
        }).join('');
        if (currentVal && items.some((i) => i.slug === currentVal)) {
            seFormSlug.value = currentVal;
        }
    }

    if (seFilterForm) {
        const currentFilter = seFilterForm.value;
        seFilterForm.innerHTML = '<option value="">Todos los formularios</option>' + items.map((item) =>
            `<option value="${escapeHtml(item.slug)}">${escapeHtml(item.title)}</option>`
        ).join('');
        if (currentFilter) seFilterForm.value = currentFilter;
    }
}

function resetScheduledExportForm() {
    if (!seForm) return;
    seForm.reset();
    if (seEditId) seEditId.value = '';
    if (seEditTarget) seEditTarget.value = '';
    if (seFormHeading) seFormHeading.textContent = 'Programar envío de exportación por correo';
    if (seSubmitBtn) seSubmitBtn.textContent = 'Programar envío';
    if (seCancelEditBtn) seCancelEditBtn.classList.add('hidden');
    if (seFormError) seFormError.style.display = 'none';
    document.querySelectorAll('.se-format-checkbox').forEach((cb) => {
        cb.checked = cb.value === 'pdf';
    });
}

function getScheduledExportStatusBadge(row) {
    if (row.status === 'sent') {
        const countInfo = row.row_count !== null && row.row_count !== undefined ? ` (${row.row_count} reg.)` : '';
        return `<span class="badge-status active">✓ Enviado${countInfo}</span>`;
    }
    if (row.status === 'processing') {
        return `<span class="badge-status inactive">⏳ Procesando</span>`;
    }
    if (row.status === 'failed') {
        return `<span class="badge-status inactive" style="background:#fef2f2; color:#991b1b;" title="${escapeHtml(row.last_error || '')}">❌ Error</span>`;
    }
    if (row.status === 'cancelled') {
        return `<span class="badge-status inactive">○ Cancelado</span>`;
    }
    return `<span class="badge-status inactive">🕒 Pendiente</span>`;
}

function renderScheduledExportsTable() {
    if (!scheduledExportsBody) return;

    const filterSlug = seFilterForm?.value || '';
    const filterStatus = seFilterStatus?.value || '';

    const filtered = scheduledExportsData.filter((row) => {
        if (filterSlug && row.form_slug !== filterSlug) return false;
        if (filterStatus && row.status !== filterStatus) return false;
        return true;
    });

    if (filtered.length === 0) {
        scheduledExportsBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 28px; color: #64748b;">
            No hay envíos programados${scheduledExportsData.length ? ' que coincidan con el filtro' : ' todavía'}.
        </td></tr>`;
        if (scheduledExportsFooter) {
            scheduledExportsFooter.textContent = scheduledExportsData.length
                ? `Mostrando 0 de ${scheduledExportsData.length} envíos programados.`
                : '';
        }
        return;
    }

    scheduledExportsBody.innerHTML = filtered.map((row) => {
        const targetLabel = row._dbTarget === 'local' ? '🖥️ Local' : '☁️ Nube';
        const formatsLabel = (row.formats || []).map((f) => f.toUpperCase()).join(', ');
        const toLabel = (row.to_emails || []).join(', ');
        const ccLabel = (row.cc_emails || []).length ? row.cc_emails.join(', ') : '';
        const errHint = row.status === 'failed' && row.last_error
            ? `<div style="font-size:0.75rem; color:#991b1b; margin-top:4px;">${escapeHtml(row.last_error)}</div>`
            : '';

        return `
            <tr data-id="${escapeHtml(row.id)}" data-target="${escapeHtml(row._dbTarget)}">
                <td>
                    <strong>${escapeHtml(row.form_title || row.form_slug)}</strong>
                    <div style="font-size:0.76rem; color:#64748b;">${escapeHtml(row.table_name)}</div>
                </td>
                <td>${targetLabel}</td>
                <td>${escapeHtml(formatScheduleDateTime(row.send_at) || '-')}</td>
                <td><strong>${escapeHtml(formatsLabel)}</strong></td>
                <td>
                    <div><strong>Para:</strong> ${escapeHtml(toLabel)}</div>
                    ${ccLabel ? `<div style="font-size:0.8rem; color:#475569;"><strong>CC:</strong> ${escapeHtml(ccLabel)}</div>` : ''}
                    ${row.subject ? `<div style="font-size:0.76rem; color:#64748b;">Asunto: ${escapeHtml(row.subject)}</div>` : ''}
                </td>
                <td>${getScheduledExportStatusBadge(row)}${errHint}</td>
                <td>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary btn-se-edit" data-id="${escapeHtml(row.id)}" data-target="${escapeHtml(row._dbTarget)}" style="padding:4px 9px; font-size:0.78rem;">Editar</button>
                        <button type="button" class="btn btn-primary btn-se-send-now" data-id="${escapeHtml(row.id)}" data-target="${escapeHtml(row._dbTarget)}" style="padding:4px 9px; font-size:0.78rem;">Enviar ahora</button>
                        <button type="button" class="btn btn-logout btn-se-delete" data-id="${escapeHtml(row.id)}" data-target="${escapeHtml(row._dbTarget)}" style="padding:4px 9px; font-size:0.78rem;">Eliminar</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    if (scheduledExportsFooter) {
        scheduledExportsFooter.textContent = `Mostrando ${filtered.length} de ${scheduledExportsData.length} envíos programados.`;
    }
}

async function loadScheduledExports() {
    if (!scheduledExportsBody) return;
    try {
        const [cloudRes, localRes] = await Promise.all([
            supabase.from('scheduled_exports').select('*').order('send_at', { ascending: false }),
            (hasSeparateLocalDb && localDbAvailable)
                ? Promise.resolve(supabaseLocal.from('scheduled_exports').select('*').order('send_at', { ascending: false })).catch(() => ({ data: [] }))
                : Promise.resolve({ data: [] })
        ]);

        const cloudRows = (cloudRes?.data || []).map((r) => ({ ...r, _dbTarget: 'cloud' }));
        const localRows = (localRes?.data || []).map((r) => ({ ...r, _dbTarget: 'local' }));
        scheduledExportsData = [...cloudRows, ...localRows].sort(
            (a, b) => new Date(b.send_at).getTime() - new Date(a.send_at).getTime()
        );
    } catch (err) {
        console.warn('No se pudieron cargar los envíos programados:', err);
        scheduledExportsData = [];
    }

    renderScheduledExportsTable();
    if (currentSection === 'scheduledExports') {
        updateHeaderCounts();
    }
}

if (seUseCloseAtBtn) {
    seUseCloseAtBtn.addEventListener('click', () => {
        const slug = seFormSlug?.value;
        if (!slug) return;
        const closeAt = formSettingsMap[slug]?.close_at;
        if (!closeAt) {
            alert('El formulario seleccionado no tiene una fecha de cierre programada.');
            return;
        }
        if (seSendAt) seSendAt.value = isoToLocalInput(closeAt);
    });
}

if (seCancelEditBtn) {
    seCancelEditBtn.addEventListener('click', resetScheduledExportForm);
}

if (seRefreshBtn) {
    seRefreshBtn.addEventListener('click', () => {
        populateScheduledExportFormOptions();
        loadScheduledExports();
    });
}

if (seFilterForm) seFilterForm.addEventListener('change', renderScheduledExportsTable);
if (seFilterStatus) seFilterStatus.addEventListener('change', renderScheduledExportsTable);

if (seForm) {
    seForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (seFormError) seFormError.style.display = 'none';

        const showSeError = (msg) => {
            if (seFormError) {
                seFormError.textContent = msg;
                seFormError.style.display = 'block';
            } else {
                alert(msg);
            }
        };

        const slug = seFormSlug?.value || '';
        const meta = resolveExportTargetMeta(slug, FORMS_REGISTRY, formSettingsMap);
        const sendAtIso = localInputToIso(seSendAt?.value || '');
        if (!sendAtIso) {
            showSeError('Introduce una fecha y hora de envío válida.');
            return;
        }

        const selectedFormats = normalizeExportFormats(
            Array.from(document.querySelectorAll('.se-format-checkbox:checked')).map((el) => el.value)
        );
        if (selectedFormats.length === 0) {
            showSeError('Selecciona al menos un formato de exportación (PDF, Excel o CSV).');
            return;
        }

        const toParsed = parseEmailList(seToEmails?.value || '');
        if (toParsed.invalid.length > 0) {
            showSeError(`Correos inválidos en "Para": ${toParsed.invalid.join(', ')}`);
            return;
        }
        if (toParsed.emails.length === 0) {
            showSeError('Debes indicar al menos un correo destinatario en "Para".');
            return;
        }

        const ccParsed = parseEmailList(seCcEmails?.value || '');
        if (ccParsed.invalid.length > 0) {
            showSeError(`Correos inválidos en "CC": ${ccParsed.invalid.join(', ')}`);
            return;
        }

        if (meta.dbTarget === 'local' && hasSeparateLocalDb && !localDbAvailable) {
            showSeError('El servidor local no está disponible en este momento. No se pueden programar envíos para formularios en Local.');
            return;
        }

        const targetClient = meta.dbTarget === 'local' ? supabaseLocal : supabase;
        const editId = seEditId?.value?.trim() || '';
        const prevTarget = seEditTarget?.value?.trim() || meta.dbTarget;
        const payload = {
            form_slug: meta.slug,
            table_name: meta.tableName,
            form_title: meta.title,
            send_at: sendAtIso,
            formats: selectedFormats,
            to_emails: toParsed.emails,
            cc_emails: ccParsed.emails,
            subject: (seSubject?.value || '').trim() || null,
            status: 'pending',
            last_error: null,
            updated_at: new Date().toISOString()
        };

        if (seSubmitBtn) seSubmitBtn.disabled = true;
        try {
            if (editId && prevTarget === meta.dbTarget) {
                const { error } = await targetClient
                    .from('scheduled_exports')
                    .update(payload)
                    .eq('id', editId);
                if (error) throw error;
            } else {
                const { error } = await targetClient
                    .from('scheduled_exports')
                    .insert(payload);
                if (error) throw error;

                if (editId && prevTarget !== meta.dbTarget) {
                    const prevClient = prevTarget === 'local' ? supabaseLocal : supabase;
                    await prevClient.from('scheduled_exports').delete().eq('id', editId);
                }
            }

            resetScheduledExportForm();
            await loadScheduledExports();
        } catch (err) {
            console.error('Error guardando envío programado:', err);
            showSeError(`No se pudo guardar el envío programado: ${err.message || 'verifica que la migración 0012 esté aplicada.'}`);
        } finally {
            if (seSubmitBtn) seSubmitBtn.disabled = false;
        }
    });
}

if (scheduledExportsBody) {
    scheduledExportsBody.addEventListener('click', async (e) => {
        const editBtn = e.target.closest('.btn-se-edit');
        if (editBtn) {
            const id = editBtn.dataset.id;
            const target = editBtn.dataset.target;
            const row = scheduledExportsData.find((r) => String(r.id) === String(id) && r._dbTarget === target);
            if (!row) return;

            populateScheduledExportFormOptions();
            if (seEditId) seEditId.value = row.id;
            if (seEditTarget) seEditTarget.value = row._dbTarget;
            if (seFormSlug) seFormSlug.value = row.form_slug;
            if (seSendAt) seSendAt.value = isoToLocalInput(row.send_at);
            if (seToEmails) seToEmails.value = (row.to_emails || []).join(', ');
            if (seCcEmails) seCcEmails.value = (row.cc_emails || []).join(', ');
            if (seSubject) seSubject.value = row.subject || '';
            document.querySelectorAll('.se-format-checkbox').forEach((cb) => {
                cb.checked = (row.formats || []).includes(cb.value);
            });

            if (seFormHeading) seFormHeading.textContent = 'Editar envío programado';
            if (seSubmitBtn) seSubmitBtn.textContent = 'Guardar cambios';
            if (seCancelEditBtn) seCancelEditBtn.classList.remove('hidden');
            if (seFormError) seFormError.style.display = 'none';
            seForm?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        const sendNowBtn = e.target.closest('.btn-se-send-now');
        if (sendNowBtn) {
            const id = sendNowBtn.dataset.id;
            const target = sendNowBtn.dataset.target;
            if (target === 'local' && hasSeparateLocalDb && !localDbAvailable) {
                alert('El servidor local no está disponible en este momento.');
                return;
            }
            if (!confirm('¿Generar la exportación en memoria y enviar el correo ahora mismo?')) return;

            const client = target === 'local' ? supabaseLocal : supabase;
            sendNowBtn.disabled = true;
            sendNowBtn.textContent = 'Enviando…';
            try {
                const { data: { session } } = await client.auth.getSession();
                const headers = session?.access_token
                    ? { Authorization: `Bearer ${session.access_token}` }
                    : undefined;
                const { data, error } = await client.functions.invoke('send-scheduled-exports', {
                    body: { jobId: id },
                    headers
                });
                if (error) throw error;
                const firstResult = data?.results?.[0];
                if (firstResult?.status === 'failed') {
                    alert(`Error al enviar: ${firstResult.error || 'Fallo SMTP'}`);
                } else {
                    alert(`Correo enviado correctamente (${firstResult?.rowCount ?? 0} registros).`);
                }
                await loadScheduledExports();
            } catch (err) {
                console.error('Error al ejecutar envío inmediato:', err);
                alert(`No se pudo enviar ahora: ${err.message || 'verifica que la Edge Function send-scheduled-exports esté desplegada.'}`);
            } finally {
                sendNowBtn.disabled = false;
                sendNowBtn.textContent = 'Enviar ahora';
            }
            return;
        }

        const deleteBtn = e.target.closest('.btn-se-delete');
        if (deleteBtn) {
            const id = deleteBtn.dataset.id;
            const target = deleteBtn.dataset.target;
            if (target === 'local' && hasSeparateLocalDb && !localDbAvailable) {
                alert('El servidor local no está disponible en este momento.');
                return;
            }
            if (!confirm('¿Eliminar este envío programado?')) return;

            const client = target === 'local' ? supabaseLocal : supabase;
            deleteBtn.disabled = true;
            try {
                const { error } = await client.from('scheduled_exports').delete().eq('id', id);
                if (error) throw error;
                if (seEditId?.value === id) resetScheduledExportForm();
                await loadScheduledExports();
            } catch (err) {
                alert(`No se pudo eliminar: ${err.message}`);
            } finally {
                deleteBtn.disabled = false;
            }
        }
    });
}
