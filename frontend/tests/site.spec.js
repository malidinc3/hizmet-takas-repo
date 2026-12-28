import { test, expect } from "@playwright/test";
test("Kayıt, profil ve örnek teklif", async ({ page: p }) => {
  await p.goto("/");
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  await click("Nasıl çalışır?");
  await expect(p.locator(".how-it-works")).toBeFocused();
  await expect(p.locator(".how-it-works .step")).toHaveCount(4);
  await click("Üye ol");
  await p.getByLabel("Ad soyad").fill("Test Üye");
  await p.locator("form input[type=email]").fill("test@example.com");
  await p.locator("input[type=password]").first().fill("Demo1234");
  await p.locator("input[type=password]").last().fill("Demo1234");
  await p.getByRole("checkbox").check();
  await click("Ücretsiz üye ol");
  await click("Demo bağlantısını aç");
  await click("Profilini oluştur");
  await p.locator("select").first().selectOption("İzmir");
  await click("Kaydet ve devam et");
  await expect(p.locator("main h1")).toHaveText("Hizmet ekle");
  for (const title of ["İngilizce konuşma pratiği", "Logo tasarımı"]) {
    await expect(p.locator("main h1")).toHaveText(title === "Logo tasarımı" ? "İhtiyaçlarını belirle" : "Hizmet ekle");
    await p.getByRole("combobox", { name: "Kategori", exact: true }).selectOption("Eğitim");
    await p.getByLabel("Alt kategori").selectOption("other");
    await p.getByLabel("Hizmet adı").fill(title);
    await p.locator("textarea").fill("Örnek açıklama");
    await click(title === "Logo tasarımı" ? "İhtiyaç ekle" : "Yeni hizmet ekle");
    await click("Kaydet ve devam et");
  }
  await click("AI eşleşmelerimi gör");
  await expect(p.locator(".match-card")).toContainText("Elif Yılmaz");
  await click("Takas teklifi gönder");
  await click("Teklifi onayla");
  await expect(p.locator("dialog")).toContainText("Takaslarım");
  await p.keyboard.press("Escape");
  await click("Takaslarım");
  await expect(p.locator("main")).toContainText("Bekliyor");
  await p.getByLabel("Profil menüsü").click();
  await click("Profilim");
  await expect(p.locator("main")).toContainText("Test Üye");
  await p.reload();
  await expect(p.locator("main")).toContainText("Test Üye");
});
test("Arama, sonuçlar, filtre, hizmet ve profil", async ({ page: p }) => {
  await p.goto("/#/kesfet?people=1");
  await expect(p.locator(".service-directory")).toBeVisible();
  await expect(p.getByText("Kişiler", { exact: true })).toHaveCount(0);
  await expect(p.locator(".person")).toHaveCount(0);
  await p.getByLabel("Hizmet veya kişi ara").fill("a");
  await p.keyboard.press("Enter");
  await expect(p.locator(".person")).toHaveCount(12);
  await p.getByLabel("Sonraki").click();
  await expect(p.locator(".person")).toHaveCount(4);
  await p.getByLabel("Hizmet veya kişi ara").fill("logo");
  await p.keyboard.press("Enter");
  await p.getByText("Filtreler", { exact: true }).click();
  await p.locator("dialog select").first().selectOption("İzmir");
  await p.getByText("Sonuçları göster").click();
  await p.getByText("Hizmeti incele").first().click();
  await p.getByText("Takas teklifi gönder").click();
  await expect(p.locator("dialog")).toContainText("Önce giriş yap");
  await p.keyboard.press("Escape");
  await p.getByText("Profili incele").click();
  await p.getByText("Değerlendirmeler (10)").click();
  await expect(p.locator(".review")).toHaveCount(2);
});
test("Şifre yenileme", async ({ page: p }) => {
  await p.goto("/#/unuttum");
  await p.locator("input").fill("demo@example.test");
  await p.locator("form .btn").click();
  await p.getByText("Demo bağlantısını aç").click();
  await p.locator("input").first().fill("Test1234");
  await p.locator("input").last().fill("Test1234");
  await p.locator("form .btn").click();
  await expect(p.locator("main")).toContainText("Şifren yenilendi");
});
test("Klavye ile ana içeriğe geçilir ve hareket azaltma tercihi uygulanır", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#/kesfet");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  await expect(page.getByRole("button", { name: /Arka plan videosunu/ })).toHaveCount(0);
  await page.getByLabel("Hizmet veya kişi ara").fill("Gitar");
  await page.getByRole("button", { name: "Filtreler" }).click();
  await expect(page.getByRole("dialog", { name: "Filtreler" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Küçük ekranlarda taşma ve JS hatası yok", async ({ page: p }) => {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  for (const width of [320, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 800 });
    for (const path of ["", "uye", "giris", "kesfet", "profil/0", "hizmet/0"]) {
      await p.goto("/#/" + path);
      await p.waitForTimeout(90);
      expect(
        await p.evaluate(() => document.body.scrollWidth),
        path,
      ).toBeLessThanOrEqual(width);
    }
  }
  expect(errors).toEqual([]);
});
test("Keşfet, hizmet detayı ve Profilim mevcut API'leri kullanır", async ({
  page: p,
}) => {
  let sent = null;
  const listing = {
    id: 26,
    user_id: 20,
    skill_id: 7,
    type: "offered",
    description: "Gerçek katalog ilanı",
  };
  await p.route("http://127.0.0.1:8199/**", (route) => {
    const url = new URL(route.request().url());
    const data = {
      "/skills": [{ id: 7, name: "Tasarım", category_id: 3 }],
      "/categories": [{ id: 3, name: "Tasarım", slug: "design" }],
      "/users/me": { id: 15, name: "Demo" },
      "/users/20": { id: 20, name: "Nesibe" },
      "/users/20/services": [listing],
      "/users/20/reviews": [],
      "/users/15": { id: 15, name: "Demo" },
      "/users/15/reviews": [],
      "/search": url.searchParams.get("q") === "Tasarım" ? [listing] : [],
      "/users/15/services": [],
    };
    if (url.pathname === "/services" && route.request().method() === "POST") {
      sent = route.request().postDataJSON();
      expect(route.request().headers()["x-local-demo-user"]).toBe("15");
      data["/services"] = sent.skill_id
        ? { ...sent, id: 28, user_id: 15 }
        : { ...sent, id: 27, user_id: 15, skill_id: 8, category_id: 9, category_name: "Yeni Alan", category_status: "pending" };
    }
    return route.fulfill({
      json: data[url.pathname] || {},
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
      },
    });
  });
  await p.goto("http://127.0.0.1:5190/");
  await expect(p.locator(".categories .category")).toHaveCount(8);
  await p.goto("http://127.0.0.1:5190/#/kesfet");
  await expect(p.getByText("Backend servisleri")).toHaveCount(0);
  await p.getByLabel("Hizmet veya kişi ara").fill("Tasarım");
  await p.getByRole("link", { name: "Hizmeti incele" }).click();
  await expect(p.locator("main h1")).toHaveText("Tasarım");
  await expect(p.locator("main")).toContainText("Gerçek katalog ilanı");
  await p.goto("http://127.0.0.1:5190/#/profil/ben");
  await p.getByRole("button", { name: "Yerel demo ile giriş yap" }).click();
  await p.getByRole("button", { name: "Hizmet ekle" }).click();
  await p.getByRole("combobox", { name: "Kategori" }).selectOption("new");
  await p.getByLabel("Hizmet adı", { exact: true }).fill("Serbest hizmet başlığı");
  const description = "Bu hizmet kapsamında başlangıç seviyesinde birebir uygulamalı eğitim veriyorum.";
  await p.getByLabel("Açıklama").fill(description);
  await p.getByLabel("Yeni kategori adı").fill("Yeni Alan");
  await p.locator("dialog button[type=submit]").click();
  await expect(p.locator("main")).toContainText("Hizmet eklendi.");
  await expect(p.locator("main")).toContainText("Onay bekliyor");
  expect(sent).toEqual({ title: "Serbest hizmet başlığı", new_category: "Yeni Alan", type: "offered", description });
  await p.getByRole("button", { name: "Hizmet ekle" }).click();
  await p.getByRole("combobox", { name: "Kategori", exact: true }).selectOption("3");
  await p.getByLabel("Alt kategori").selectOption({ label: "Tasarım" });
  await p.getByLabel("Açıklama").fill("Katalog ilanı");
  await p.locator("dialog button[type=submit]").click();
  await expect.poll(() => sent).toEqual({ skill_id: 7, type: "offered", description: "Katalog ilanı" });
});
test.describe("Mobil menü", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("İlk dokunuşta açılır, dışarıya dokununca kapanır", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menü", exact: true });
    const nav = page.locator("#main-nav");
    await expect(menu).toBeVisible();
    await menu.tap({ position: { x: 4, y: 4 } });
    await expect(nav).toBeVisible();
    await page.touchscreen.tap(15, 700);
    await expect(nav).toBeHidden();
    await menu.tap();
    await nav.getByRole("link", { name: "Keşfet" }).tap();
    await expect(page).toHaveURL(/#\/kesfet$/);
    await expect(nav).toBeHidden();
  });
});
