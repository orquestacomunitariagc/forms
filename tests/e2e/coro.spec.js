import { test, expect } from "@playwright/test";

test.describe("Coro Infantil", () => {
    test("el formulario público está disponible", async ({ page }) => {
        await page.goto("/coro_infantil_ocgc/index.html");

        await expect(page.locator("form")).toBeVisible({ timeout: 25_000 });
        await expect(page.locator("#childName")).toBeVisible();
        await expect(page.locator("#guardianName")).toBeVisible();
        await expect(page.locator("#authorization")).toBeVisible();
    });

    test("calcula la edad a partir de la fecha de nacimiento", async ({ page }) => {
        await page.goto("/coro_infantil_ocgc/index.html");
        await expect(page.locator("#birthDate")).toBeVisible({ timeout: 25_000 });

        await page.locator("#birthDate").fill("2015-03-10");
        await expect(page.locator("#childAge")).not.toHaveValue("");
    });

    test("la página de agradecimiento existe", async ({ page }) => {
        const response = await page.goto("/coro_infantil_ocgc/thank-you.html");
        expect(response?.status()).toBe(200);
        await expect(page.locator(".thank-you-box")).toBeVisible();
    });
});
