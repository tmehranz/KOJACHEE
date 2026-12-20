import { test, expect } from "@playwright/test";

test("published KOJACHEE app boots without an uncaught page error", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/KOJACHEE/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#root")).not.toBeEmpty();
  await expect(page.locator("body")).toContainText(/کجاچی|KOJACHEE/i);
  expect(pageErrors).toEqual([]);
});

test("store navigation exposes the catalog search when available", async ({ page }) => {
  await page.goto("/KOJACHEE/", { waitUntil: "domcontentloaded" });
  const storeNav = page.getByRole("button", { name: /فروشگاه/ }).first();
  await expect(storeNav).toBeVisible();
  await storeNav.click();
  await expect(page.getByRole("textbox", { name: "جست‌وجوی محصولات" })).toBeVisible();
});

test("trip planner equipment workspace shows the destination-aware gear advisor", async ({ page }) => {
  await page.goto("/KOJACHEE/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /سفر من/ }).first().click();
  await page.getByRole("button", { name: /وسایل و تجهیزات/ }).click();
  await expect(page.getByRole("heading", { name: "تجهیزات مناسب مقصدت" })).toBeVisible();
});
