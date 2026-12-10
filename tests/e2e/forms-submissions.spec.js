import { test, expect } from "@playwright/test";
import pg from "pg";

const LOCAL_DB_URL =
    process.env.TEST_DB_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const RUN_TAG = `E2E-${Date.now()}`;

let db;
let originalTenoresPublished = null;

test.describe.serial("Envíos reales y persistencia en base de datos local", () => {
    test.beforeAll(async () => {
        db = new pg.Client({ connectionString: LOCAL_DB_URL });
        await db.connect();

        // Guardar estado previo de tenores_bajos y habilitar temporalmente para E2E
        const { rows } = await db.query(
            "select published from public.form_settings where slug = 'tenores_bajos'"
        );
        originalTenoresPublished = rows[0]?.published ?? false;

        await db.query(
            "update public.form_settings set published = true where slug in ('tenores_bajos', 'coro_infantil', 'asistencia', 'ensayos_tarde')"
        );
    });

    test.afterAll(async () => {
        if (!db) return;

        // Limpiar únicamente los registros creados en esta ejecución
        await db.query(
            "delete from public.respuestas_tenores_bajos where full_name like $1",
            [`${RUN_TAG}%`]
        );
        await db.query(
            "delete from public.inscripciones_coro_infantil where guardian_name like $1",
            [`${RUN_TAG}%`]
        );
        await db.query(
            "delete from public.respuestas_asistencia where full_name like $1",
            [`${RUN_TAG}%`]
        );
        await db.query(
            "delete from public.respuestas_ensayos_tarde where full_name like $1",
            [`${RUN_TAG}%`]
        );

        if (originalTenoresPublished !== null) {
            await db.query(
                "update public.form_settings set published = $1 where slug = 'tenores_bajos'",
                [originalTenoresPublished]
            );
        }

        await db.end();
    });

    test("Tenores y Bajos: envía con compromiso, guarda en BD y bloquea volver atrás", async ({ page }) => {
        const fullName = `${RUN_TAG} Tenor Comprometido`;
        const email = "tenor.e2e@example.com";

        await page.goto("/tenores_bajos/index.html");
        await expect(page.locator("#registrationForm")).toBeVisible({ timeout: 25_000 });

        await page.fill("#fullName", fullName);
        await page.fill("#email", email);
        await page.fill("#phone", "600 111 222");
        await page.locator('input[name="voiceType"][value="Tenor"]').check();
        await page.locator('input[name="choirExperience"][value="si"]').check();
        await page.locator('input[name="attendanceCommitment"][value="si"]').check();
        await page.fill("#comments", "Sin incidencias");
        await page.check("#dataProtection");

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/tenores_bajos\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.respuestas_tenores_bajos where full_name = $1",
            [fullName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].email).toBe(email);
        expect(rows[0].phone).toBe("600 111 222");
        expect(rows[0].voice_type).toBe("Tenor");
        expect(rows[0].previous_choir_experience).toBe(true);
        expect(rows[0].attendance_commitment).toBe(true);
        expect(rows[0].attendance_justification).toBeNull();
        expect(rows[0].comments).toBe("Sin incidencias");
        expect(rows[0].data_protection_accepted).toBe(true);

        // Volver atrás no debe regresar al formulario (window.location.replace lo quitó del historial)
        await page.goBack();
        await expect(page).not.toHaveURL(/\/tenores_bajos\/index\.html/);
    });

    test("Tenores y Bajos: envía sin compromiso con justificación obligatoria", async ({ page }) => {
        const fullName = `${RUN_TAG} Voz Sin Compromiso`;
        const justification = "Trabajo a turnos rotativos los martes.";

        await page.goto("/tenores_bajos/index.html");
        await expect(page.locator("#registrationForm")).toBeVisible({ timeout: 25_000 });

        await page.fill("#fullName", fullName);
        await page.fill("#email", "duda.e2e@example.com");
        await page.fill("#phone", "611 222 333");
        await page.locator('input[name="voiceType"][value="No lo sé"]').check();
        await page.locator('input[name="choirExperience"][value="no"]').check();
        await page.locator('input[name="attendanceCommitment"][value="no"]').check();
        await expect(page.locator("#justificationGroup")).toBeVisible();
        await page.fill("#justification", justification);
        await page.check("#dataProtection");

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/tenores_bajos\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.respuestas_tenores_bajos where full_name = $1",
            [fullName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].voice_type).toBe("No lo sé");
        expect(rows[0].previous_choir_experience).toBe(false);
        expect(rows[0].attendance_commitment).toBe(false);
        expect(rows[0].attendance_justification).toBe(justification);
    });

    test("Coro Infantil: envía familia monoparental y guarda en BD", async ({ page }) => {
        const guardianName = `${RUN_TAG} Tutor Uno`;
        const childName = `${RUN_TAG} Aspirante Uno`;

        await page.goto("/coro_infantil_ocgc/index.html");
        await expect(page.locator("#registrationForm")).toBeVisible({ timeout: 25_000 });

        await page.locator('input[name="familyType"][value="monoparental"]').check();
        await page.fill("#guardianName", guardianName);
        await page.locator('input[name="guardianRelationship"][value="Madre"]').check();
        await page.fill("#guardianPhone", "622 333 444");
        await page.fill("#guardianEmail", "tutor1.e2e@example.com");

        await page.fill("#childName", childName);
        await page.fill("#birthDate", "2016-05-14");
        await page.locator('input[name="choirExperience"][value="no"]').check();
        await page.fill("#musicalBackground", "Sin estudios previos");
        await page.locator('input[name="auditionSlot"][value="De 17:00 a 18:00h"]').check();
        await page.locator('input[name="rehearsalAvailability"][value="Sí, total disponibilidad"]').check();
        await page.check("#authorization");
        await page.check("#dataProtection");

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/coro_infantil_ocgc\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.inscripciones_coro_infantil where guardian_name = $1",
            [guardianName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].guardian_relationship).toBe("Madre");
        expect(rows[0].guardian2_name).toBeNull();
        expect(rows[0].child_name).toBe(childName);
        expect(rows[0].choir_experience).toBe(false);
        expect(rows[0].audition_slot).toBe("De 17:00 a 18:00h");
        expect(rows[0].authorization_accepted).toBe(true);
        expect(rows[0].data_protection_accepted).toBe(true);
    });

    test("Coro Infantil: envía dos progenitores con alergias y experiencia previa", async ({ page }) => {
        const guardianName = `${RUN_TAG} Progenitor A`;
        const guardian2Name = `${RUN_TAG} Progenitor B`;
        const childName = `${RUN_TAG} Aspirante Dos`;

        await page.goto("/coro_infantil_ocgc/index.html");
        await expect(page.locator("#registrationForm")).toBeVisible({ timeout: 25_000 });

        await page.locator('input[name="familyType"][value="dos_progenitores"]').check();
        await expect(page.locator("#guardian2Block")).toBeVisible();

        await page.fill("#guardianName", guardianName);
        await page.locator('input[name="guardianRelationship"][value="Padre"]').check();
        await page.fill("#guardianPhone", "633 444 555");
        await page.fill("#guardianEmail", "progA.e2e@example.com");

        await page.fill("#guardian2Name", guardian2Name);
        await page.locator('input[name="guardian2Relationship"][value="Madre"]').check();
        await page.fill("#guardian2Phone", "644 555 666");
        await page.fill("#guardian2Email", "progB.e2e@example.com");
        await page.fill("#emergencyPhone", "928 111 222");

        await page.fill("#childName", childName);
        await page.fill("#birthDate", "2014-09-20");
        await page.locator('input[name="choirExperience"][value="si"]').check();
        await page.fill("#musicalBackground", "Coro escolar y lenguaje musical");
        await page.fill("#medicalNotes", "Alergia leve a frutos secos");
        await page.locator('input[name="auditionSlot"][value="De 18:00 a 19:00h"]').check();
        await page.locator('input[name="rehearsalAvailability"][value="Depende de otras actividades"]').check();
        await page.check("#authorization");
        await page.check("#dataProtection");

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/coro_infantil_ocgc\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.inscripciones_coro_infantil where guardian_name = $1",
            [guardianName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].guardian2_name).toBe(guardian2Name);
        expect(rows[0].guardian2_email).toBe("progB.e2e@example.com");
        expect(rows[0].emergency_phone).toBe("928 111 222");
        expect(rows[0].choir_experience).toBe(true);
        expect(rows[0].medical_notes).toBe("Alergia leve a frutos secos");
    });

    test("Ficha de Participación (asistencia): envía Orquesta con asistencia regular", async ({ page }) => {
        const fullName = `${RUN_TAG} Músico Orquesta`;

        await page.goto("/asistencia/index.html?t=OCGC-GRUPO-ASISTENCIA-2026");
        await expect(page.locator("#downloadPlan")).toBeVisible({ timeout: 25_000 });

        const orquestaRadio = page.locator("#groupOptions input[value='orquesta']");
        if (await orquestaRadio.isVisible()) {
            await orquestaRadio.check();
        }
        await page.click("#downloadPlan");
        await expect(page.locator("#pdfModal")).toBeVisible();
        await page.click("#pdfModal .close-modal");

        await expect(page.locator("#confirmation-section")).toBeVisible();
        await page.check("#readPlanification");
        await expect(page.locator("#rest-of-form")).toBeVisible();

        await page.fill("#fullName", fullName);
        await page.selectOption("#instrument", "Violín primero");

        // Elegir primera opción de disponibilidad de conciertos (todos)
        const firstConcertOption = page.locator('#concertOptions input[type="radio"]').first();
        await firstConcertOption.check();

        await expect(page.locator("#rehearsal-section")).toBeVisible();
        await page.locator('input[name="rehearsalCommitment"][value="Asistencia regular"]').check();
        await page.fill("#observations", "Disponible todo el programa");

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/asistencia\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.respuestas_asistencia where full_name = $1",
            [fullName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].grupo).toBe("orquesta");
        expect(rows[0].instrument).toBe("Violín primero");
        expect(rows[0].rehearsal_commitment).toBe("Asistencia regular");
        expect(rows[0].observations).toBe("Disponible todo el programa");
    });

    test("Ensayos de Tarde: envía disponibilidad con selección de fechas", async ({ page }) => {
        const fullName = `${RUN_TAG} Músico Tarde`;

        await page.goto("/ensayos_tarde/index.html?t=OCGC-GRUPO-ENSAYOS-2026");
        await expect(page.locator("#afternoonForm")).toBeVisible({ timeout: 25_000 });

        await page.fill("#fullName", fullName);
        await page.selectOption("#instrument", "Violonchelo");

        const firstDateOption = page.locator('#dateOptions input[type="radio"]').first();
        await expect(firstDateOption).toBeVisible();
        const chosenValue = await firstDateOption.inputValue();
        await firstDateOption.check();

        await page.click("#submitBtn");
        await expect(page).toHaveURL(/\/ensayos_tarde\/thank-you\.html$/, { timeout: 15_000 });

        const { rows } = await db.query(
            "select * from public.respuestas_ensayos_tarde where full_name = $1",
            [fullName]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].instrument).toBe("Violonchelo");
        expect(rows[0].available_dates).toBe(chosenValue);
    });
});
