import { test, expect } from "@playwright/test";

test.describe("Acceso de miembros", () => {
    test("sin sesión muestra el formulario de entrada", async ({ page }) => {
        await page.goto("/acceso/index.html");

        await expect(page.locator("#loginCard")).toBeVisible();
        await expect(page.locator("#email")).toBeVisible();
        await expect(page.locator("#password")).toBeVisible();
        await expect(page.locator("#memberCard")).toBeHidden();
    });

    test("valida que se rellenen correo y contraseña", async ({ page }) => {
        await page.goto("/acceso/index.html");
        await page.locator("#loginBtn").click();

        await expect(page.locator("#loginStatus")).toBeVisible();
        await expect(page.locator("#loginStatus")).toContainText("correo");
    });
});

test.describe("Panel de administración", () => {
    test("sin sesión muestra el login y no el panel", async ({ page }) => {
        await page.goto("/admin.html");

        await expect(page.locator("#login-section")).toBeVisible();
        await expect(page.locator("#dashboard-section")).toBeHidden();
        await expect(page.locator("#email")).toBeVisible();
        await expect(page.locator("#password")).toBeVisible();
    });

    test("el menú incluye censo e invitaciones", async ({ page }) => {
        await page.goto("/admin.html");

        await expect(page.locator("#navMembersCensoBtn")).toHaveCount(1);
        await expect(page.locator("#navInvitacionesBtn")).toHaveCount(1);
        await expect(page.locator("#section-invitaciones")).toHaveCount(1);
        await expect(page.locator("#invitacionForm")).toHaveCount(1);
    });
});
