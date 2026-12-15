import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
    PORTAL_TIMEZONE,
    localInputToIso,
    isoToLocalInput,
    formatScheduleDateTime,
    getFormScheduleState
} from "../../assets/lib/schedule.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("localInputToIso e isoToLocalInput convierten correctamente invierno (UTC+0) y verano (UTC+1)", () => {
    assert.equal(PORTAL_TIMEZONE, "Atlantic/Canary");

    const winterIso = localInputToIso("2026-01-15T12:00");
    assert.equal(winterIso, "2026-01-15T12:00:00.000Z");
    assert.equal(isoToLocalInput(winterIso), "2026-01-15T12:00");

    const summerIso = localInputToIso("2026-07-15T12:00");
    assert.equal(summerIso, "2026-07-15T11:00:00.000Z");
    assert.equal(isoToLocalInput(summerIso), "2026-07-15T12:00");

    assert.equal(localInputToIso(""), null);
    assert.equal(isoToLocalInput(null), "");
});

test("formatScheduleDateTime formatea la fecha en español en la zona horaria del portal", () => {
    const formatted = formatScheduleDateTime("2026-07-15T11:00:00.000Z");
    assert.match(formatted, /15\/07\/2026/);
    assert.match(formatted, /12:00/);
});

test("getFormScheduleState evalúa publicación manual y ventana horaria", () => {
    const now = new Date("2026-07-15T11:00:00.000Z"); // 12:00 en verano

    assert.equal(getFormScheduleState({ published: false, open_at: null, close_at: null }, now).status, "closed_manual");
    assert.equal(getFormScheduleState({ published: false, open_at: null, close_at: null }, now).open, false);

    assert.equal(getFormScheduleState({ published: true, open_at: "2026-07-15T11:00:01.000Z", close_at: null }, now).status, "scheduled");
    assert.equal(getFormScheduleState({ published: true, open_at: "2026-07-15T11:00:01.000Z", close_at: null }, now).open, false);

    // Aunque published fuera false al guardar, al llegar open_at se abre
    assert.equal(
        getFormScheduleState({
            published: false,
            open_at: "2026-07-15T11:00:00.000Z",
            close_at: "2026-07-15T12:00:00.000Z",
            updated_at: "2026-07-15T10:00:00.000Z"
        }, now).status,
        "open"
    );
    assert.equal(
        getFormScheduleState({
            published: false,
            open_at: "2026-07-15T11:00:00.000Z",
            close_at: "2026-07-15T12:00:00.000Z",
            updated_at: "2026-07-15T10:00:00.000Z"
        }, now).open,
        true
    );

    // Si se cerró manualmente después de open_at, permanece cerrado
    assert.equal(
        getFormScheduleState({
            published: false,
            open_at: "2026-07-15T10:30:00.000Z",
            close_at: "2026-07-15T12:00:00.000Z",
            updated_at: "2026-07-15T10:45:00.000Z"
        }, now).status,
        "closed_manual"
    );

    assert.equal(getFormScheduleState({ published: true, open_at: null, close_at: "2026-07-15T11:00:00.000Z" }, now).status, "expired");
    assert.equal(getFormScheduleState({ published: true, open_at: null, close_at: "2026-07-15T11:00:00.000Z" }, now).open, false);

    // Si se reabrió manualmente después de close_at, permanece abierto
    assert.equal(
        getFormScheduleState({
            published: true,
            open_at: null,
            close_at: "2026-07-15T10:30:00.000Z",
            updated_at: "2026-07-15T10:45:00.000Z"
        }, now).status,
        "open"
    );
});

test("los identificadores de schedule.js no contienen referencias geográficas", () => {
    const source = readFileSync(join(ROOT, "assets/lib/schedule.js"), "utf8");
    const withoutTzString = source.replaceAll('"Atlantic/Canary"', '""');
    assert.doesNotMatch(withoutTzString, /canari/i);
});
