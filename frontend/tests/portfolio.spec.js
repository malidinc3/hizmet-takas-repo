import { test, expect } from "@playwright/test";

test("Önceki portföy çalışması hizmete bağlanır ve başlık değişince korunur", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    sessionStorage.demo = "1";
    sessionStorage.demoProfile = JSON.stringify({
      name: "Demo Üye",
      offered: [
        {
          title: "Logo",
          category: "Tasarım",
          description: "Çizim",
          mode: "Çevrim içi",
          level: "Orta",
        },
      ],
      wanted: [],
      portfolio: [
        {
          id: "old",
          title: "İlk logo",
          description: "Örnek",
          image: "/photos/p2.jpg",
        },
      ],
    });
  });
  await page.reload();
  await page.goto("/#/profil/ben?tab=2");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Hizmete bağlanmamış çalışmalar (1)");
  await click("İlk logo işlemleri");
  await click("Düzenle");
  await page.getByLabel("İlgili hizmet").selectOption({ label: "Logo" });
  await click("Kaydet");
  await click("Logo işlemleri");
  await click("Düzenle");
  await page.locator("dialog input").fill("Yeni hizmet adı");
  await click("Kaydet");
  await page.reload();
  await click("Hizmeti incele");
  await expect(page.locator("dialog")).toContainText("Yeni hizmet adı");
  await expect(page.locator("dialog")).toContainText("İlk logo");
});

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
  await expect(page.getByRole("tab", { name: /Portföy/ })).toHaveCount(0);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const name of ["Logo", "Afiş"]) {
    await click("Hizmet ekle");
    await page.locator("dialog select").first().selectOption("Tasarım");
    await page.getByLabel("Alt kategori").selectOption("other");
    await page.locator("dialog input").fill(name);
    await page.locator("dialog textarea").fill(name + " tasarımı");
    await click("Kaydet");
  }
  const cards = page.locator(".listing");
  await cards.first().getByText("Portföy ekle").click();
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
  const preview = cards.first().locator(".portfolio-preview");
  await expect(preview).toContainText("1 çalışma");
  await expect(preview.locator("img")).toBeVisible();
  await expect(cards.last().locator(".portfolio-preview")).toHaveCount(0);
  await preview.click();
  await expect(page.locator("dialog")).toHaveCSS("width", "550px");
  await expect(page.locator(".portfolio-card img")).toHaveCSS("aspect-ratio", "16 / 9");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Düzenle", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await cards.last().getByText("Hizmeti incele").click();
  await expect(page.getByText("Portföy (0)")).toBeVisible();
  await expect(page.getByText("Logo taslağı")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await cards.first().getByText("Hizmeti incele").click();
  await expect(page.getByText("Portföy (1)")).toBeVisible();
  await expect(page.getByText("Logo taslağı")).toBeVisible();
  await click("Kıyı logosu");
  await expect(page.getByRole("dialog").last().locator("img")).toBeVisible();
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
  await expect(preview).toHaveCount(0);
  await page.goto("/#/profil/0?tab=2");
  await expect(page.getByRole("tab").first()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("Portföy ekle")).toHaveCount(0);
});
