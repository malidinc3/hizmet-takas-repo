import { test, expect } from "@playwright/test";

test("Kaydet ve devam et son hizmeti ve ihtiyacı bir kez kaydeder", async ({
  page,
}) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByText("Profilimi düzenle").click();
  await page.getByText("Adımı atla").click();
  const advance = () =>
    page.getByText("Kaydet ve devam et", { exact: true }).click();
  for (const title of ["Gitar dersi", "Keratin bakımı"]) {
    await page.getByLabel("Hizmet adı").fill(title);
    await advance();
    await expect(page.getByLabel("Hizmet adı")).toHaveValue(title);
    await page.locator("select").first().selectOption("Günlük yaşam");
    await page.locator("textarea").fill("Örnek açıklama");
    await advance();
  }
  await expect(page.getByText("Hazırsın!")).toBeVisible();
  await page.reload();
  await page.getByLabel("Profil menüsü").click();
  await page.getByText("Profilim", { exact: true }).click();
  await expect(page.getByText("Hizmetler (1)")).toBeVisible();
  await page.getByText("İhtiyaçlar (1)").click();
  await expect(page.getByText("Keratin bakımı", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keratin bakımı işlemleri" }).click();
  await page.getByRole("button", { name: "Düzenle", exact: true }).click();
  await page.getByLabel("Aranan hizmet adı").fill("Keratin bakımı güncel");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(
    page.getByText("Keratin bakımı güncel", { exact: false }),
  ).toBeVisible();
  await page.goto("/#/profil/ben?tab=1");
  await expect(page.getByText("İhtiyaçlar (1)")).toBeVisible();
});
