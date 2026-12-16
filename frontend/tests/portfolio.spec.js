import { test, expect } from "@playwright/test";

async function checkMenuLayout(page) {
  const panel = page.locator(".work-options");
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  for (const button of await panel.getByRole("button").all()) {
    const fits = await button.evaluate((el) => {
      const text = document.createRange();
      text.selectNodeContents(el.lastChild);
      return (
        text.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth
      );
    });
    expect(fits).toBe(true);
  }
}
test("Portföye çalışma ekleme, saklama, düzenleme ve silme", async ({
  page,
}) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByLabel("Profil menüsü").click();
  await expect(page.locator("nav aside").locator("a, button")).toHaveText([
    "Profilim",
    "Hesap ayarları",
    "Çıkış yap",
  ]);
  await page.getByText("Profilim", { exact: true }).click();
  await page.getByRole("tab", { name: "Portföy (0)" }).click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Çalışma ekle");
  await page.getByLabel("Çalışma adı").fill("Kıyı logosu");
  const file = page.locator("dialog input[type=file]");
  await file.setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("alert")).toContainText("okunamadı");
  await file.setInputFiles("public/photos/p2.jpg");
  await expect(page.getByAltText("Görsel ön izlemesi")).toBeVisible();
  await page.locator("dialog textarea").fill("Logo taslağı");
  await click("Kaydet");
  await expect(page.getByText("Çalışma eklendi.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Düzenle", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Portföy (1)")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Logo taslağı")).toBeVisible();
  await click("Kıyı logosu");
  await expect(page.locator("dialog img")).toBeVisible();
  await page.keyboard.press("Escape");
  const menu = page.getByRole("button", { name: "Kıyı logosu işlemleri" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await checkMenuLayout(page);
  await expect(
    page.getByRole("button", { name: "Sil", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByText("Logo taslağı").click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await click("Düzenle");
  await page.getByLabel("Çalışma adı").fill("Yeni logo");
  await click("Kaydet");
  await expect(page.getByText("Yeni logo")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Yeni logo işlemleri");
  await checkMenuLayout(page);
  await click("Sil");
  await click("Evet, sil");
  await expect(page.getByText("Portföy (0)")).toBeVisible();
  await page.goto("/#/profil/0?tab=2");
  await expect(page.getByText("Portföy (6)")).toBeVisible();
  await expect(page.getByText("Çalışma ekle")).toHaveCount(0);
});
