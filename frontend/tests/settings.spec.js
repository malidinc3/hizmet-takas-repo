import { expect, test } from "@playwright/test";

for (const action of ["password", "email", "close", "preferences"]) {
  test(`Doğrulanmış hesap ayarları · ${action}`, async ({ page }) => {
    const headers = {
      "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, PATCH, POST, OPTIONS",
    };
    const account = { id: 7, name: "Test", email: "test@example.test" };
    const settings = { email_verified: true, has_password: true, show_location: true,
      notifications: { message: true, exchange_pending: true, exchange_status: true, review_received: true } };
    const token = "s".repeat(43);
    await page.addInitScript(value => sessionStorage.emailCodeSession = value, token);
    const writes = [];
    await page.route("http://127.0.0.1:8199/**", async route => {
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const path = new URL(req.url()).pathname;
      if (req.method() !== "GET") {
        expect(req.headers().authorization).toBe("Bearer " + token);
        writes.push([path, req.postDataJSON()]);
        if (path === "/users/me/settings") Object.assign(settings, req.postDataJSON());
        else if (path === "/users/me/email/request")
          return route.fulfill({ headers, status: 202, json: { challenge_id: "abc" } });
        else return route.fulfill({ headers, status: 204 });
      }
      return route.fulfill({ headers, json: path === "/users/me" ? account : path === "/users/me/settings" ? settings : [] });
    });
    await page.goto("http://127.0.0.1:5191/#/ayarlar");
    await expect(page.getByText("Doğrulandı", { exact: true })).toBeVisible();
    const dialog = page.getByRole("dialog");
    const current = dialog.locator('[autocomplete="current-password"]');
    const submit = dialog.locator('button[type="submit"]');
    if (action === "preferences") {
      await page.getByRole("tab", { name: "Gizlilik" }).click();
      await page.getByRole("switch").click();
      await expect(page.getByRole("switch")).not.toBeChecked();
      await page.getByRole("tab", { name: "Bildirim tercihleri" }).click();
      await page.getByRole("switch", { name: "Yeni mesajlar" }).click();
      await page.getByText("Tercihleri kaydet").click();
      await expect(page.getByRole("status")).toContainText("hesabına kaydedildi");
      expect(writes[0]).toEqual(["/users/me/settings", { show_location: false }]);
      expect(settings.notifications.message).toBe(false);
      return;
    }
    if (action === "password") {
      await page.getByRole("tab", { name: "Güvenlik" }).click();
      await page.getByText("Şifreyi değiştir").click();
      await current.fill("Current1");
      await dialog.locator('[autocomplete="new-password"]').first().fill("Updated2");
      await dialog.locator('[autocomplete="new-password"]').last().fill("Updated2");
      await submit.click();
      await expect(page).toHaveURL(/#\/giris$/);
      expect(writes[0]).toEqual(["/users/me/password", { current_password: "Current1", password: "Updated2" }]);
    } else if (action === "email") {
      await page.getByText("E-postayı değiştir").click();
      await dialog.locator("input[type=email]").fill("new@example.test");
      await current.fill("Current1");
      await submit.click();
      await dialog.locator("[name=previous_code]").fill("111111");
      await dialog.locator("[name=code]").fill("222222");
      await submit.click();
      await expect(page).toHaveURL(/#\/giris$/);
      expect(writes[1]).toEqual(["/users/me/email/confirm", { challenge_id: "abc", previous_code: "111111", code: "222222" }]);
    } else {
      await page.getByText("Hesabımı kapat").click();
      await current.fill("Current1");
      await expect(submit).toBeDisabled();
      await dialog.getByRole("checkbox").check();
      await submit.click();
      await expect(page).toHaveURL(/#\/giris$/);
      expect(writes[0]).toEqual(["/users/me/close", { current_password: "Current1", confirmed: true }]);
    }
    expect(await page.evaluate(() => sessionStorage.getItem("emailCodeSession"))).toBeNull();
  });
}

test("Ayarlar giriş gerektirir", async ({ page }) => {
  await page.goto("/#/ayarlar");
  await expect(page.locator('main input[type="password"]')).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);
});

test("Mobil menü, sekmeler, demo engeli ve bildirim tercihleri", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.demo = "1";
    sessionStorage.demoBlocked = "[1]";
  });
  await page.goto("/");
  await page.getByLabel("Profil menüsü").click();
  await page.getByText("Hesap ayarları", { exact: true }).click();
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(page.getByRole("tab")).toHaveCount(5);
  await expect(page.getByRole("tab", { name: "Hesap" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Hesabımı kapat")).toBeDisabled();
  await page.getByRole("tab", { name: "Hesap" }).press("ArrowRight");
  await expect(page.getByText("Şifreyi değiştir")).toBeDisabled();
  await page.getByRole("tab", { name: "Gizlilik" }).click();
  await expect(page.getByText("KVKK bilgilendirmesi")).toBeVisible();
  await page.getByRole("tab", { name: "Engellenen kullanıcılar" }).click();
  await page.getByText("Engeli kaldır", { exact: true }).click();
  await page.getByText("Vazgeç").click();
  await page.getByText("Engeli kaldır", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Engeli kaldır" }).click();
  await expect(page.getByText("Engellediğin kullanıcı yok.")).toBeVisible();
  await page.getByRole("tab", { name: "Bildirim tercihleri" }).click();
  await expect(page.getByRole("switch")).toHaveCount(4);
  await page.getByRole("switch", { name: "Takas teklifleri" }).click();
  await page.getByText("Tercihleri kaydet").click();
  await expect(page.getByRole("status")).toContainText("kaydedildi");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
  await page.goto("/#/bildirimler");
  await expect(page.getByText("Takas tamamlandı")).toBeVisible();
  await expect(page.getByText("Yeni takas teklifi")).toHaveCount(0);
});

test("Hesap güncelleme, engel kaldırma ve kodla şifre yenileme", async ({ page }) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET, PATCH, POST, DELETE, OPTIONS",
  };
  const user = { id: 15, name: "Deniz", email: "deniz@example.test" };
  const token = "t".repeat(43);
  let blocked = true;
  let fail = true;
  await page.addInitScript(value => sessionStorage.emailCodeSession = value, token);
  await page.route("http://127.0.0.1:8199/**", async route => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(req.url()).pathname;
    if (req.method() !== "GET") expect(req.headers().authorization).toBe("Bearer " + token);
    if (path === "/users/me" && req.method() === "PATCH") {
      expect(req.postDataJSON()).toEqual({ name: "Deniz Kaya" });
      if (fail) {
        fail = false;
        return route.fulfill({ status: 503, headers, json: {} });
      }
      user.name = req.postDataJSON().name;
    }
    if (path === "/blocks/21") {
      expect(req.method()).toBe("DELETE");
      blocked = false;
      return route.fulfill({ status: 204, headers });
    }
    if (path === "/auth/password/reset/request") {
      expect(req.postDataJSON()).toEqual({ email: user.email });
      return route.fulfill({ status: 202, headers, json: { challenge_id: "test-id" } });
    }
    if (path === "/auth/password/reset/confirm") {
      expect(req.postDataJSON()).toEqual({ challenge_id: "test-id", code: "123456", password: "Example1" });
      return route.fulfill({ status: 204, headers });
    }
    const data = { "/users/me": user, "/blocks": blocked ? [{ blocked_id: 21 }] : [], "/users/21": { name: "Ece" } };
    return route.fulfill({ headers, json: data[path] || [] });
  });
  await page.goto("http://127.0.0.1:5191/#/ayarlar");
  await page.getByText("Bilgileri düzenle").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("input[type=email]")).not.toBeEditable();
  await dialog.getByLabel("Ad soyad").fill("Deniz Kaya");
  await dialog.getByText("Kaydet").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByText("Kaydet").click();
  await expect(page.getByText("Deniz Kaya")).toBeVisible();
  await page.goto("http://127.0.0.1:5191/#/engellenenler");
  await page.getByText("Engeli kaldır", { exact: true }).click();
  await dialog.getByText("Engeli kaldır", { exact: true }).click();
  await expect(page.getByText("Engellediğin kullanıcı yok.")).toBeVisible();
  await page.getByRole("tab", { name: "Güvenlik" }).click();
  await page.getByText("Şifreyi değiştir").click();
  await dialog.getByText("Doğrulama kodu gönder").click();
  await dialog.locator("[name=code]").fill("123456");
  await dialog.locator("[name=password]").fill("Example1");
  await dialog.getByRole("button", { name: "Yeni şifre göster" }).click();
  await expect(dialog.locator("[name=password]")).toHaveAttribute("type", "text");
  const submit = dialog.getByRole("button", { name: "Şifreyi değiştir" });
  await dialog.locator("[name=password-confirmation]").fill("Example2");
  await expect(submit).toBeDisabled();
  await dialog.locator("[name=password-confirmation]").fill("Example1");
  await submit.click();
  await expect(page).toHaveURL(/#\/giris$/);
  await expect(page.getByRole("status")).toContainText("Şifren yenilendi");
  expect(await page.evaluate(() => sessionStorage.getItem("emailCodeSession"))).toBeNull();
});
