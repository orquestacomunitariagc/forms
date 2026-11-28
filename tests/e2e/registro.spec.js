import { test, expect } from "@playwright/test";

test.describe("Alta de miembros (wizard)", () => {
    test("sin código de invitación muestra la pantalla de acceso", async ({ page }) => {
        await page.goto("/registro/index.html");

        await expect(page.locator("#gateCard")).toBeVisible({ timeout: 20_000 });
        await expect(page.locator("#inviteCode")).toBeVisible();
        await expect(page.locator("#wizardCard")).toBeHidden();
    });

    test("un código inexistente se rechaza", async ({ page }) => {
        await page.goto("/registro/index.html");
        await expect(page.locator("#gateCard")).toBeVisible({ timeout: 20_000 });

        await page.locator("#inviteCode").fill("NO-EXISTE-9999");
        await page.locator("#inviteSubmit").click();

        await expect(page.locator("#gateStatus")).toBeVisible({ timeout: 20_000 });
        await expect(page.locator("#gateStatus")).toContainText(/no existe|no es válid/i);
        await expect(page.locator("#wizardCard")).toBeHidden();
    });

    test("el enlace con ?code= válido abre el asistente en el paso 1", async ({ page }) => {
        await page.goto("/registro/index.html?code=OCGC-TEST-0001");

        await expect(page.locator("#wizardCard")).toBeVisible({ timeout: 25_000 });
        await expect(page.locator("#stepIndicator")).toContainText("Paso 1 de 5");
        await expect(page.locator("#gateCard")).toBeHidden();
    });
});
