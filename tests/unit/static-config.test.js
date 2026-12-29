import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(relativePath) {
    return readFileSync(join(ROOT, relativePath), "utf8");
}

test("el registro apunta el Coro Infantil al módulo unificado", () => {
    const registry = read("assets/forms-registry.js");
    assert.match(registry, /slug:\s*'coro_infantil'/);
    assert.match(registry, /href:\s*'coro_infantil_ocgc\/index\.html'/);
    assert.doesNotMatch(registry, /href:\s*'coro_infantil\/index\.html'/);
});

test("el registro usa la tabla miembros y acceso por invitación", () => {
    const registry = read("assets/forms-registry.js");
    assert.match(registry, /slug:\s*'registro'[\s\S]*?table:\s*'miembros'/);
    assert.match(registry, /slug:\s*'registro'[\s\S]*?defaultAccessType:\s*'invite'/);
});

test("el gate valida y consume tokens mediante RPC", () => {
    const gate = read("assets/form-gate.js");
    assert.match(gate, /validateFormToken/);
    assert.match(gate, /recordTokenUsage/);
    assert.match(gate, /completeFormSubmission/);
    assert.match(gate, /window\.location\.replace/);
    assert.match(gate, /pageshow/);
    assert.match(gate, /sessionStorage/);
    assert.match(gate, /options\.backHref \|\| null/);
    assert.doesNotMatch(gate, /from\('form_tokens'\)/);

    const registry = read("assets/forms-registry.js");
    assert.match(registry, /validar_token_formulario/);
    assert.match(registry, /consumir_token_formulario/);
    assert.match(registry, /checkDatabaseAvailability/);
    assert.match(registry, /hasSeparateLocalServer/);
});

test("el alta usa el RPC de desarrollo y el flujo de producción", () => {
    const invites = read("assets/lib/invites.js");
    assert.match(invites, /dev_registrar_miembro/);
    assert.match(invites, /signUpMember/);
    assert.match(invites, /registrar_miembro/);
    assert.match(invites, /supabaseAuth/);

    const registro = read("registro/script.js");
    assert.match(registro, /params\.get\(["']code["']\)/);
    assert.match(registro, /isLocalEnvironment/);
    assert.match(registro, /completeRegistration/);
    assert.match(registro, /resumeRegistration/);

    const migration = read("supabase/migrations/0007_alta_segura.sql");
    assert.match(migration, /correo de la sesión no coincide/);
});

test("producción usa un seed propio con los formularios cerrados", () => {
    const seed = read("supabase/prod/seed.sql");
    assert.doesNotMatch(seed, /OCGC-TEST-0001/);
    assert.doesNotMatch(seed, /insert into public\.form_tokens/);

    const closed = seed.match(/false,\s*'(group|public|invite)'/g) || [];
    assert.ok(closed.length >= 4, "los formularios deben crearse cerrados");

    const script = read("scripts/db-apply.mjs");
    assert.match(script, /--prod/);
    assert.match(script, /--local/);
    assert.match(script, /path\.join\(root,\s*'supabase',\s*'prod',\s*'seed\.sql'\)/);
    assert.ok(existsSync(join(ROOT, "supabase/config.toml")), "falta supabase/config.toml");
});

test("el despliegue publica solo el portal, excluye miembros y protege admin.html", () => {
    const build = read("scripts/build-site.mjs");
    assert.match(build, /SUPABASE_URL/);
    assert.match(build, /SUPABASE_ANON_KEY/);
    assert.match(build, /ADMIN_PATH/);
    assert.match(build, /_site/);
    assert.match(build, /PUBLIC_ENTRIES/);
    assert.doesNotMatch(build, /'acceso'/);
    assert.doesNotMatch(build, /'registro'/);
    assert.doesNotMatch(build, /PUBLIC_ENTRIES\s*=\s*\[[^\]]*'admin\.html'/);

    const workflow = read(".github/workflows/static.yml");
    assert.match(workflow, /node scripts\/build-site\.mjs/);
    assert.match(workflow, /ADMIN_PATH/);
    assert.match(workflow, /path: '_site'/);
    assert.doesNotMatch(workflow, /path: '\.'/);
});

test("el panel permite el modo invitación y enlaza al alta", () => {
    const admin = read("admin.js");
    assert.match(admin, /value="invite"/);
    assert.match(admin, /btn-goto-invites/);
});

test("las migraciones definen las tablas y políticas clave", () => {
    const rls = read("supabase/migrations/0005_rls_rpc.sql");
    assert.match(rls, /alter table public\.miembros enable row level security/);
    assert.match(rls, /create policy miembros_select_own/);
    assert.match(rls, /create policy miembros_admin_update/);
    assert.match(rls, /create policy inscripciones_coro_insert/);
    // Los tokens solo son accesibles para administración (no hay política para anon).
    assert.match(rls, /create policy form_tokens_admin_all/);
    assert.doesNotMatch(rls, /create policy form_tokens_select_all/);
});

test("existe el módulo unificado del Coro con sus assets", () => {
    for (const file of [
        "coro_infantil_ocgc/index.html",
        "coro_infantil_ocgc/script.js",
        "coro_infantil_ocgc/style.css",
        "coro_infantil_ocgc/thank-you.html",
        "registro/index.html",
        "acceso/index.html",
        "assets/admin-invitaciones.js"
    ]) {
        assert.ok(existsSync(join(ROOT, file)), `falta ${file}`);
    }
});

test("el admin ya no contiene el bypass de credenciales locales", () => {
    const admin = read("admin.js");
    assert.doesNotMatch(admin, /dev-auth\.js/);
    assert.doesNotMatch(admin, /devSession\s*=\s*true/);
    assert.match(admin, /es_admin/);
    assert.match(admin, /v_miembros_completo/);
});

test("el seed define los formularios, la invitación de prueba y el admin", () => {
    const seed = read("supabase/seed.sql");
    assert.match(seed, /OCGC-TEST-0001/);
    assert.match(seed, /form_settings/);
    assert.match(seed, /admin_users/);
});

test("la convocatoria de tenores y bajos está registrada y es editable", () => {
    const registry = read("assets/forms-registry.js");
    assert.match(registry, /slug:\s*'tenores_bajos'/);
    assert.match(registry, /href:\s*'tenores_bajos\/index\.html'/);
    assert.match(registry, /table:\s*'respuestas_tenores_bajos'/);

    for (const file of [
        "tenores_bajos/index.html",
        "tenores_bajos/script.js",
        "tenores_bajos/style.css",
        "tenores_bajos/thank-you.html",
        "supabase/migrations/0006_tenores_bajos.sql"
    ]) {
        assert.ok(existsSync(join(ROOT, file)), `falta ${file}`);
    }

    // El horario de ensayos y la pregunta de compromiso están integrados en index.html.
    const formHtml = read("tenores_bajos/index.html");
    assert.match(formHtml, /Martes/);
    assert.match(formHtml, /Sábados/);
    assert.match(formHtml, /18:00 a 22:00/);
    assert.match(formHtml, /attendanceCommitment/);
    assert.match(formHtml, /name="choirExperience"/);
    assert.match(formHtml, /id="justificationGroup"/);

    const script = read("tenores_bajos/script.js");
    assert.match(script, /previous_choir_experience/);
    assert.match(script, /attendance_commitment/);
    assert.match(script, /attendance_justification/);

    // La tabla solo deja leer a administración y exige justificar el "no".
    const migration = read("supabase/migrations/0006_tenores_bajos.sql");
    assert.match(migration, /create table if not exists public\.respuestas_tenores_bajos/);
    assert.match(migration, /previous_choir_experience boolean not null/);
    assert.match(migration, /attendance_commitment boolean not null/);
    assert.match(migration, /attendance_justification text/);

    const adminHtml = read("admin.html");
    assert.match(adminHtml, /id="navTenoresBajosBtn"/);
    assert.match(adminHtml, /id="section-tenores-bajos"/);
    assert.match(adminHtml, /id="tenoresBajosBody"/);

    const adminJs = read("admin.js");
    assert.match(adminJs, /respuestas_tenores_bajos/);
    assert.match(adminJs, /exportChildrenPdf/);
    assert.match(adminJs, /exportTenoresBajosCsv/);
    assert.match(adminJs, /exportTenoresBajosExcel/);
    assert.match(adminJs, /exportTenoresBajosPdf/);
});

test("la arquitectura dual permite elegir BD cloud/local desde admin y soporta correo de registro infantil", () => {
    const supaCfg = read("assets/supabase-config.js");
    assert.match(supaCfg, /LOCAL_PROD_CONFIG/);
    assert.match(supaCfg, /getSupabaseConfig/);

    const registry = read("assets/forms-registry.js");
    assert.match(registry, /setFormDbTarget/);
    assert.match(registry, /getAnonClientForForm/);
    assert.match(registry, /db_target/);

    const adminHtml = read("admin.html");
    assert.match(adminHtml, /id="confirmPurgeModal"/);

    const adminJs = read("admin.js");
    assert.match(adminJs, /form-db-target-select/);
    assert.match(adminJs, /setFormDbTarget/);
    assert.match(adminJs, /ensureDynamicFormTabs/);
    assert.match(adminJs, /exportDynamicFormCsv/);
    assert.match(adminJs, /exportDynamicFormExcel/);
    assert.match(adminJs, /exportDynamicFormPdf/);
    assert.match(adminJs, /exportAndPurgeDynamicFormCsv/);
    assert.match(adminJs, /openPurgeConfirmationModal/);

    assert.ok(
        existsSync(join(ROOT, "supabase/migrations/0010_registro_coro_infantil_admin_delete.sql")),
        "falta supabase/migrations/0010_registro_coro_infantil_admin_delete.sql"
    );
    assert.ok(
        existsSync(join(ROOT, "scripts/import-registro-csv.mjs")),
        "falta scripts/import-registro-csv.mjs"
    );

    const edgeFn = read("supabase/functions/send-confirmation-email/index.ts");
    assert.match(edgeFn, /respuestas_registro_coro_infantil/);
    assert.match(edgeFn, /buildRegistroCoroInfantilEmail/);

    assert.ok(
        existsSync(join(ROOT, "supabase/migrations/0009_form_settings_db_target.sql")),
        "falta supabase/migrations/0009_form_settings_db_target.sql"
    );
    assert.ok(
        existsSync(join(ROOT, "supabase/local_server/0001_local_server_email_webhook.sql")),
        "falta supabase/local_server/0001_local_server_email_webhook.sql"
    );

    const repoAdapter = read("assets/form-builder/infrastructure/supabase-form-repository.js");
    assert.match(repoAdapter, /getAnonClientForForm/);

    const regCoroScript = read("registro_coro_infantil/script.js");
    assert.match(regCoroScript, /slug:\s*REGISTRO_CORO_INFANTIL_SCHEMA\.slug/);
});

test("pruebas_coro tiene plantilla de correo y triggers de notificación", () => {
    const edgeFn = read("supabase/functions/send-confirmation-email/index.ts");
    assert.match(edgeFn, /function buildPruebasCoroEmail/);
    assert.match(edgeFn, /payload\.table === "pruebas_coro"/);
    assert.match(edgeFn, /buildPruebasCoroEmail\(record\)/);

    const devWebhook = read("supabase/dev/0002_dev_email_webhook.sql");
    assert.match(devWebhook, /create trigger trg_dev_email_pruebas_coro/);
    assert.match(devWebhook, /after insert on public\.pruebas_coro/);

    const localWebhook = read("supabase/local_server/0001_local_server_email_webhook.sql");
    assert.match(localWebhook, /create trigger trg_minors_email_pruebas_coro/);
    assert.match(localWebhook, /after insert on public\.pruebas_coro/);
});
