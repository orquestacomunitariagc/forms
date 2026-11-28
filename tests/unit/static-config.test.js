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
    assert.doesNotMatch(gate, /from\('form_tokens'\)/);

    const registry = read("assets/forms-registry.js");
    assert.match(registry, /validar_token_formulario/);
    assert.match(registry, /consumir_token_formulario/);
});

test("el alta usa el RPC de desarrollo y el wizard acepta ?code=", () => {
    const invites = read("assets/lib/invites.js");
    assert.match(invites, /dev_registrar_miembro/);
    assert.match(invites, /registrar_miembro/);

    const registro = read("registro/script.js");
    assert.match(registro, /params\.get\(["']code["']\)/);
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
