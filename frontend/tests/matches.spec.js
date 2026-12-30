import { test, expect } from "@playwright/test";
import { matches } from "../src/services/matchingService.js";
import { sampleProfile } from "../src/data.js";

test("Karşılıklı hizmet, biçim, konum, engel ve hesap kontrolleri", () => {
  const ids = (changes = {}, blocked = []) =>
    matches({ ...sampleProfile, ...changes }, blocked).map((m) => m.person.id);
  expect(ids()).toEqual([0, 1, 2]);
  expect(ids({ city: "Ankara" })).toEqual([0, 2]);
  expect(ids({ id: 1 }, [0])).toEqual([2]);
  expect(ids({ wanted: [] })).toEqual([]);
  expect(
    ids({
      offered: sampleProfile.offered.map((row) => ({
        ...row,
        mode: "Çevrim içi",
      })),
    }),
  ).toEqual([0, 2]);
  expect(ids({ hiddenMatches: [2] })).toEqual([0, 1]);
});

test("Eşleşme kartında karşı tarafın profil fotoğrafı gösterilir", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "a".repeat(43)));
  const data = {
    "/users/me": { id: 15, name: "Ali" },
    "/users/21": { id: 21, name: "Halil" },
    "/users/21/details": { avatar_url: "/users/21/avatar" },
    "/users/me/services": [{ id: 77, type: "offered", title: "Gitar" }],
    "/users/21/services": [{ id: 78, type: "offered", title: "İngilizce" }],
    "/matches": { matches: [{ user_id: 21, offered_service_id: 78, suggested_exchange_service_id: 77, match_score: 1 }] },
  };
  await page.route("http://127.0.0.1:8199/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (path === "/users/21/avatar") return route.fulfill({ headers, contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/>' });
    return route.fulfill({ headers, json: data[path] ?? [] });
  });
  await page.goto("http://127.0.0.1:5191/#/eslesmeler");
  const avatar = page.locator(".match-card img.avatar");
  await expect(avatar).toHaveAttribute("alt", "Halil");
  await expect.poll(() => avatar.evaluate((img) => img.naturalWidth)).toBe(24);
});

for (const source of ["catalog", undefined]) {
  test(`Puansız eşleşmede sayı gösterilmez (${source ?? "eski yanıt"})`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "a".repeat(43)));
    const data = {
      "/users/me": { id: 12, name: "Ali" },
      "/users/15": { id: 15, name: "Örnek" },
      "/users/me/services": [{ id: 986, type: "offered", title: "Mobil Uygulama Geliştirme" }],
      "/users/15/services": [{ id: 993, type: "offered", title: "Kuaför" }],
      "/matches": { matches: [{ user_id: 15, offered_service_id: 993,
        suggested_exchange_service_id: 986, match_source: source, reason: "Kapsamı mesajla doğrula." }] },
    };
    await page.route("http://127.0.0.1:8199/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
      return route.fulfill({ headers, json: data[path] ?? [] });
    });
    await page.goto("http://127.0.0.1:5191/#/eslesmeler");
    const card = page.locator(".match-card");
    await expect(card).toContainText(source ? "Katalog eşleşmesi" : "Karşılıklı eşleşme");
    if (source) await expect(card).toContainText("Hizmet detaylarını doğrula");
    await expect(card).not.toContainText("NaN");
    await expect(card).not.toContainText("/100");
    await expect(card.locator(".match-side small")).toHaveText(["Sunacağın hizmet", "Alacağın hizmet"]);
    await expect(card.locator(".match-side h3")).toHaveText(["Mobil Uygulama Geliştirme", "Kuaför"]);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
}

test("Canlı eşleşme tercihi ilanın görüşme biçimini günceller ve yenilemede korunur", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "a".repeat(43)));
  const wanted = { id: 974, type: "wanted", title: "YKS Hazırlık", city_id: 2 };
  const data = {
    "/users/me": { id: 12, name: "Ali" },
    "/users/me/details": { city_id: 2 },
    "/cities": [{ id: 2, name: "İzmir" }],
    "/users/me/services": [{ id: 973, type: "offered", title: "Video Düzenleme", delivery_mode: "hybrid" }, wanted],
    "/users/474": { id: 474, name: "Demo" },
    "/users/474/services": [{ id: 959, type: "offered", title: "YKS Hazırlık" }],
  };
  const writes = [];
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, PATCH, OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    if (request.method() === "PATCH") {
      writes.push([path, request.postDataJSON()]);
      Object.assign(wanted, request.postDataJSON());
      return route.fulfill({ headers, json: wanted });
    }
    if (path === "/matches") {
      const matches = wanted.delivery_mode === "hybrid"
        ? [{ user_id: 474, offered_service_id: 959, suggested_exchange_service_id: 973, match_score: .688 }]
        : [];
      return route.fulfill({ headers, json: { matches } });
    }
    return route.fulfill({ headers, json: data[path] ?? [] });
  });
  await page.goto("http://127.0.0.1:5191/#/eslesmeler");
  const preferences = page.getByRole("button", { name: "Tercihleri düzenle" });
  const mode = page.getByLabel("YKS Hazırlık");
  await preferences.click();
  await expect(mode).toHaveValue("Çevrim içi");
  await mode.selectOption("Her ikisi de");
  await page.getByRole("button", { name: "Kaydet ve yenile" }).click();
  await expect(page.locator(".match-card")).toContainText("YKS Hazırlık");
  expect(writes).toEqual([["/services/974", { delivery_mode: "hybrid", city_id: 2 }]]);
  await page.reload();
  await expect(page.locator(".match-card")).toBeVisible();
  await preferences.click();
  await expect(mode).toHaveValue("Her ikisi de");
});

async function login(page) {
  await page.goto("/#/eslesmeler");
  await page.locator("form input[type=email]").fill("test@example.test");
  await page.locator("form input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await expect(page.locator(".matches")).toBeVisible();
}
test("Örnek profil ve mobil kartlar kullanıcı verisini değiştirmez", async ({
  page,
}) => {
  await login(page);
  await expect(page.getByText("Hizmet ekle", { exact: true })).toBeVisible();
  await page.getByText("Örnek eşleşmeleri gör").click();
  await expect(page.locator(".match-card")).toHaveCount(3);
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.getByText("Eşleşmelerime dön").click();
  await expect(page.locator(".match-card")).toHaveCount(0);
  await expect(page.getByText("İhtiyaç ekle", { exact: true })).toBeVisible();
});
test("Tercih, yenileme, gizleme ve doğru hizmetle teklif", async ({ page }) => {
  await login(page);
  const click = (text) => page.getByText(text, { exact: true }).click();
  await click("Hizmet ekle");
  for (const [title, button] of [
    ["İngilizce konuşma pratiği", "Hizmet ekle"],
    ["Dijital illüstrasyon", "İhtiyaç ekle"],
  ]) {
    if (button === "İhtiyaç ekle") await click("İhtiyaçlar (0)");
    await click(button);
    await page.locator("dialog select").first().selectOption("Eğitim");
    await page.getByLabel("Alt kategori").selectOption("other");
    await page.locator("dialog input").fill(title);
    await page.locator("textarea").fill("Örnek");
    await click("Kaydet");
  }
  await click("Eşleşmeler");
  const card = page.locator(".match-card");
  await expect(card).toHaveCount(1);
  await expect(card.locator("details p")).toBeHidden();
  await click("Neden eşleştik?");
  await expect(card.locator("details p")).toBeVisible();
  await click("Öneriyi gizle");
  await page.reload();
  await expect(page.getByText("Gizlenenleri geri getir")).toBeVisible();
  await expect(card).toHaveCount(0);
  await click("Gizlenenleri geri getir");
  await click("Eşleşmeleri yenile");
  await expect(card).toHaveCount(1);
  await click("Tercihleri düzenle");
  await page.getByLabel("Dijital illüstrasyon").selectOption("Yüz yüze");
  await click("Kaydet ve yenile");
  await expect(card).toHaveCount(0);
  await click("Tercihleri düzenle");
  await page.getByLabel("Dijital illüstrasyon").selectOption("Her ikisi de");
  await click("Kaydet ve yenile");
  await click("Takas teklifi gönder");
  await expect(page.locator("dialog")).toContainText(
    "Dijital illüstrasyon karşılığında İngilizce konuşma pratiği",
  );
  await click("Teklifi onayla");
  await page.keyboard.press("Escape");
  await click("Takaslarım");
  await page.getByText(/Dijital illüstrasyon · Bekliyor/).click();
  await expect(page.locator("h1")).toHaveText("Dijital illüstrasyon");
});
