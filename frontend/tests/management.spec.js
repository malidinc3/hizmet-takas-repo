import { test, expect } from "@playwright/test";
import { matches } from "../src/services/matchingService.js";

async function login(page) {
  await page.goto("/#/yonetim");
  await expect(page).toHaveURL(/#\/profil\/ben$/);
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await expect(page.getByRole("tab")).toHaveCount(3);
}
test("Yönetimde doğrulama, durum değişikliği ve silme onayı", async ({
  page,
}) => {
  await login(page);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Hizmet ekle");
  await click("Kaydet");
  await expect(page.getByRole("alert")).toHaveCount(2);
  await page.locator("dialog select").first().selectOption("Müzik ve sanat");
  await expect(page.getByLabel("Alt kategori").locator("option")).toContainText(["Gitar Eğitimi", "Diğer"]);
  await page.getByLabel("Alt kategori").selectOption("other");
  await page.locator("dialog input").fill("Gitar dersi");
  await page.locator("textarea").fill("Akor çalışması");
  await click("Kaydet");
  await click("Gitar dersi işlemleri");
  await click("Pasif yap");
  await page.reload();
  await expect(page.getByText("Pasif", { exact: true })).toBeVisible();
  await page.goto("/#/profil/ben");
  await expect(page.getByText("Hizmetler (1)")).toBeVisible();
  await click("Gitar dersi işlemleri");
  await click("Aktif yap");
  await click("Gitar dersi işlemleri");
  await click("Sil");
  await click("Vazgeç");
  await expect(page.locator("article")).toContainText("Gitar dersi");
  await click("Gitar dersi işlemleri");
  await click("Sil");
  await click("Evet, sil");
  await expect(page.getByText("Henüz hizmet eklemedin.")).toBeVisible();
});
test("Mobil ihtiyaç formu, profil ve pasif kayıtlar", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await login(page);
  await page.getByRole("tab", { name: "İhtiyaçlar (0)" }).click();
  await page.getByText("İhtiyaç ekle", { exact: true }).click();
  await page.locator("dialog select").first().selectOption("Günlük yaşam");
  await page.getByLabel("Alt kategori").selectOption("other");
  await page.locator("dialog input").fill("Keratin bakımı");
  await page.locator("textarea").fill("Saç bakımı için destek arıyorum.");
  await page.getByLabel("Aranan deneyim seviyesi").selectOption("Fark etmez");
  await page.getByLabel("Hizmet biçimi").selectOption("Yüz yüze");
  await page.getByLabel("İhtiyaç önceliği").selectOption("Yüksek");
  await expect(page.locator("dialog")).toBeVisible();
  expect(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await page.getByText("Kaydet", { exact: true }).click();
  await page.reload();
  await expect(page.locator("article")).toContainText("Fark etmez");
  await page.getByRole("button", { name: "Keratin bakımı işlemleri" }).click();
  const panel = page.locator(".work-options");
  await expect(panel).toBeVisible();
  const bounds = await panel.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  expect(
    await panel
      .locator("button")
      .evaluateAll((items) =>
        items.every((item) => item.scrollWidth <= item.clientWidth),
      ),
  ).toBeTruthy();
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.goto("/#/profil/ben?tab=1");
  await expect(page.locator(".listing")).toContainText("Yüksek");
  await expect(page.locator(".listing")).toContainText("Keratin bakımı");
});
test("Eski yönetim bağlantıları doğru profil sekmesini açar", async ({
  page,
}) => {
  await login(page);
  for (const i of [1, 2]) {
    await page.goto("/#/yonetim?tab=" + i);
    await expect(page).toHaveURL(i === 1 ? /#\/profil\/ben\?tab=1$/ : /#\/profil\/ben$/);
    await expect(page.getByRole("tab").nth(i === 1 ? 1 : 0)).toHaveAttribute(
      "aria-selected",
      "true",
    );
  }
  await page.goto("/#/profil/0");
  await expect(page.locator(".work-actions,.own-tools")).toHaveCount(0);
});
test("Pasif hizmet ve ihtiyaçlar eşleşme üretmez", () => {
  const p = {
    offered: [{ title: "İngilizce konuşma pratiği" }],
    wanted: [{ title: "Logo tasarımı" }],
  };
  expect(matches(p)).toHaveLength(1);
  for (const kind of ["offered", "wanted"])
    expect(
      matches({ ...p, [kind]: [{ ...p[kind][0], active: false }] }),
    ).toHaveLength(0);
});
