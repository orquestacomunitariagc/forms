import { test, expect } from "@playwright/test";

test.describe("Portada del portal", () => {
    test("muestra las convocatorias públicas y enlaza al Coro unificado", async ({ page }) => {
        await page.goto("/index.html");

        const grid = page.locator("#formsGrid");
        await expect(grid).toBeVisible({ timeout: 25_000 });

        const coroCard = page.locator(".form-card", { hasText: "Coro Infantil" });
        await expect(coroCard).toBeVisible();
        await expect(coroCard.locator("a.btn-card")).toHaveAttribute(
            "href",
            "coro_infantil_ocgc/index.html"
        );
    });

    test("no lista formularios de acceso restringido", async ({ page }) => {
        await page.goto("/index.html");
        await expect(page.locator("#formsGrid")).toBeVisible({ timeout: 25_000 });

        // La ficha de participación usa acceso por grupo y no debe aparecer como pública.
        await expect(page.locator('#formsGrid .form-card a[href="asistencia/index.html"]')).toHaveCount(0);
        // El alta de miembros es por invitación y tampoco se lista.
        await expect(page.locator('#formsGrid .form-card a[href="registro/index.html"]')).toHaveCount(0);
    });

    test("el pie no expone enlaces al área de miembros ni a administración", async ({ page }) => {
        await page.goto("/index.html");

        await expect(page.locator('.portal-footer a[href="acceso/index.html"]')).toHaveCount(0);
        await expect(page.locator('.portal-footer a[href="admin.html"]')).toHaveCount(0);
    });

    test("avisa cuando se pide un formulario de acceso exclusivo", async ({ page }) => {
        await page.goto("/index.html?f=registro");

        const alert = page.locator("#portalAlert");
        await expect(alert).toBeVisible({ timeout: 25_000 });
        await expect(page.locator("#portalAlertMsg")).toContainText("acceso exclusivo");
        await expect(page).toHaveURL(/index\.html\?f=registro/);
    });
});
