import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
    parseEmailList,
    normalizeExportFormats,
    resolveExportTargetMeta
} from "../../assets/lib/scheduled-exports.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("parseEmailList normaliza, deduplica y detecta correos inválidos", () => {
    const res = parseEmailList(" Admin@OCGC.es, copia@dominio.com; admin@ocgc.es , invalido ");
    assert.deepEqual(res.emails, ["admin@ocgc.es", "copia@dominio.com"]);
    assert.deepEqual(res.invalid, ["invalido"]);
});

test("normalizeExportFormats filtra formatos válidos sin duplicados", () => {
    assert.deepEqual(normalizeExportFormats(["PDF", "xlsx", "pdf", "doc"]), ["pdf", "xlsx"]);
});

test("resolveExportTargetMeta resuelve tabla y destino para formularios actuales y futuros", () => {
    const registry = [
        { slug: "tenores_bajos", title: "Tenores y Bajos", table: "respuestas_tenores_bajos" }
    ];
    const settings = {
        tenores_bajos: { db_target: "local", close_at: "2026-12-20T12:00:00.000Z" },
        nuevo_form: { title: "Nuevo Formulario", table_name: "respuestas_nuevo_form", db_target: "cloud" }
    };

    const existing = resolveExportTargetMeta("tenores_bajos", registry, settings);
    assert.equal(existing.tableName, "respuestas_tenores_bajos");
    assert.equal(existing.dbTarget, "local");
    assert.equal(existing.closeAt, "2026-12-20T12:00:00.000Z");

    const future = resolveExportTargetMeta("nuevo_form", registry, settings);
    assert.equal(future.tableName, "respuestas_nuevo_form");
    assert.equal(future.title, "Nuevo Formulario");
    assert.equal(future.dbTarget, "cloud");

    const pruebas = resolveExportTargetMeta(
        "pruebas_coro",
        [{ slug: "pruebas_coro", title: "Pruebas de Coro", table: "pruebas_coro" }],
        { pruebas_coro: { db_target: "cloud" } }
    );
    assert.equal(pruebas.tableName, "pruebas_coro");
    assert.equal(pruebas.dbTarget, "cloud");
});

test("la migración 0012 no impone FK rígida a form_settings y la Edge Function genera en memoria", () => {
    const migration = readFileSync(join(ROOT, "supabase/migrations/0012_scheduled_exports.sql"), "utf8");
    assert.match(migration, /create table if not exists public\.scheduled_exports/);
    assert.doesNotMatch(migration, /references public\.form_settings/);
    assert.match(migration, /reclamar_exportaciones_pendientes/);

    const fnPath = join(ROOT, "supabase/functions/send-scheduled-exports/index.ts");
    assert.ok(existsSync(fnPath));
    const fnSource = readFileSync(fnPath, "utf8");
    assert.doesNotMatch(fnSource, /writeTextFile|writeFile|Deno\.makeTempFile/);
    assert.match(fnSource, /attachments\.length = 0/);
    assert.match(fnSource, /pruebas_coro:\s*\{/);
    assert.match(fnSource, /textVal\(r\.voice_type\)/);
});

test("la migración 0016 permite programar exportaciones de pruebas_coro", () => {
    const migration = readFileSync(
        join(ROOT, "supabase/migrations/0016_scheduled_exports_pruebas_coro.sql"),
        "utf8"
    );
    assert.match(migration, /drop constraint if exists scheduled_exports_table_name_check/);
    assert.match(migration, /add constraint scheduled_exports_table_name_check/);
    assert.match(migration, /'pruebas_coro'/);
    assert.match(migration, /table_name ~ '\^\(respuestas\|inscripciones\)_\[a-z0-9_\]\+\$'/);
});
