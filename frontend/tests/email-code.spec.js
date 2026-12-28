import { expect, test } from "@playwright/test";

test("Oturum açıkken farklı ekranları yenilemek giriş formunu açmaz", async ({ page }) => {
  const token = "a".repeat(43);
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
  };
  await page.addInitScript((value) => {
    sessionStorage.setItem("emailCodeSession", value);
    window.loginShown = false;
    new MutationObserver(() => {
      if (document.querySelector('main input[type="password"]')) window.loginShown = true;
    }).observe(document, { childList: true, subtree: true });
  }, token);
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname;
    if (path === "/users/me") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      return route.fulfill({ headers, json: { id: 15, name: "Ali", email: "ali@example.test" } });
    }
    return route.fulfill({ headers, json: path === "/matches" ? { matches: [] } : [] });
  });
  const root = "http://127.0.0.1:5191/#/";
  await page.goto(root);
  for (const path of ["", "kesfet", "profil/ben", "eslesmeler", "takaslar", "mesajlar", "bildirimler", "engellenenler"]) {
    await page.goto(root + path);
    await page.reload();
    await expect(page.getByRole("button", { name: "Profil menüsü" })).toBeVisible();
    await expect(page).toHaveURL(root + path);
    expect(await page.evaluate(() => window.loginShown)).toBe(false);
  }
});

test("Geçici API hatasında oturum korunur ve tekrar denenebilir", async ({ page }) => {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  let available = false;
  await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "b".repeat(43)));
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (new URL(request.url()).pathname === "/users/me") {
      return available
        ? route.fulfill({ headers, json: { id: 15, name: "Ali", email: "ali@example.test" } })
        : route.fulfill({ headers, status: 503, json: { detail: "Unavailable" } });
    }
    return route.fulfill({ headers, json: [] });
  });
  await page.goto("http://127.0.0.1:5191/#/takaslar");
  await expect(page.getByRole("button", { name: "Tekrar dene" })).toBeVisible();
  await expect(page.locator('main input[type="password"]')).toHaveCount(0);
  available = true;
  await page.getByRole("button", { name: "Tekrar dene" }).click();
  await expect(page.getByRole("heading", { name: "Takaslarım" })).toBeVisible();
});

for (const retry of [true, false]) {
  test(`Fotoğraf yükleme hatasından sonra ${retry ? "tekrar yükleme" : "fotoğrafsız devam"}`, async ({ page }) => {
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, PATCH, PUT, OPTIONS",
    };
    const writes = [];
    let uploaded = false;
    await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "a".repeat(43)));
    await page.route("http://127.0.0.1:8199/**", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET") writes.push(path);
      if (path === "/users/me/avatar") {
        if (retry) {
          expect(request.postDataBuffer().length).toBeLessThan(3000000);
          expect(request.headers()["content-type"]).toMatch(/^image\/(webp|png)$/);
        }
        if (!uploaded) {
          uploaded = true;
          return route.fulfill({ status: 503, headers, json: { detail: "Storage unavailable" } });
        }
        return route.fulfill({ status: 204, headers });
      }
      const responses = {
        "/users/me": { id: 15, name: "Ali", email: "ali@example.test" },
        "/cities": [{ id: 35, name: "İzmir" }],
        "/users/me/details": {},
      };
      return route.fulfill({ headers, json: responses[path] || [] });
    });
    await page.goto("http://127.0.0.1:5191/#/basla");
    const photo = await page.evaluate((large) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = large ? 1200 : 1;
      const ctx = canvas.getContext("2d");
      const pixels = ctx.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        pixels.data[i] = Math.random() * 255;
        pixels.data[i + 1] = Math.random() * 255;
        pixels.data[i + 2] = Math.random() * 255;
        pixels.data[i + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      return canvas.toDataURL().split(",")[1];
    }, retry);
    const buffer = Buffer.from(photo, "base64");
    if (retry) expect(buffer.length).toBeGreaterThan(3000000);
    await page.getByLabel("Profil fotoğrafı (isteğe bağlı)").setInputFiles({
      name: "profil.png", mimeType: "image/png",
      buffer,
    });
    await expect(page.locator("main img.avatar")).toBeVisible();
    await expect(page.getByRole("button", { name: "Fotoğrafsız devam et" })).toBeEnabled();
    await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
    await expect(page.getByRole("alert")).toContainText("Profilin kaydedildi. Fotoğraf yüklenemedi.");
    await page.getByRole("button", { name: retry ? "Fotoğrafı tekrar yükle" : "Fotoğrafsız devam et" }).click();
    await expect(page).toHaveURL(/#\/basla\/2$/);
    expect(writes).toEqual(["/users/me", "/users/me/location", "/users/me/avatar", ...(retry ? ["/users/me/avatar"] : [])]);
    if (!retry) {
      await page.goto("http://127.0.0.1:5191/#/profil/ben");
      await page.reload();
      await expect(page.locator(".profile-head")).toContainText("Ali");
      await expect(page.locator(".profile-head img.avatar")).toHaveCount(0);
    }
  });
}

test("Üye ol ekranında e-posta kodu doğrulanınca profil açılır", async ({
  page,
}) => {
  const email = "ali@example.test";
  const challenge = "79eef4af-2fa7-4c99-9923-e67c7d6340cd";
  const token = "a".repeat(43);
  const avatar = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  let details = {};
  let releaseDistricts;
  let districtRequests = 0;
  const districtsReady = new Promise((resolve) => { releaseDistricts = resolve; });
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
  };
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (path === "/auth/password/register") {
      expect(request.postDataJSON()).toEqual({ email, name: "Ali", password: "Testing123" });
      return route.fulfill({
        status: 202,
        json: { challenge_id: challenge },
        headers,
      });
    }
    if (path === "/auth/password/login") {
      expect(request.postDataJSON()).toEqual({ email, password: "Testing123" });
      return route.fulfill({ json: { access_token: token }, headers });
    }
    if (path === "/auth/email-code/confirm") {
      const body = request.postDataJSON();
      expect(body.challenge_id).toBe(challenge);
      if (body.code !== "012345")
        return route.fulfill({ status: 400, headers });
      return route.fulfill({ json: { access_token: token }, headers });
    }
    if (path === "/users/me" || path === "/auth/email-code/logout") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
    }
    if (path === "/users/me" && request.method() === "PATCH") {
      expect(request.postDataJSON()).toEqual({ name: "Ali", bio: "" });
    }
    if (path === "/cities")
      return route.fulfill({ json: [{ id: 35, name: "İzmir" }], headers });
    if (path === "/cities/35/districts") {
      districtRequests++;
      await districtsReady;
      return route.fulfill({ json: [{ id: 52, name: "Bornova" }], headers });
    }
    if (path === "/users/me/location") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      expect(request.postDataJSON()).toEqual({ city_id: 35, district_id: 52 });
      details = { ...details, ...request.postDataJSON() };
      return route.fulfill({ json: details, headers });
    }
    if (path === "/users/me/avatar") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      expect(request.headers()["content-type"]).toBe("image/png");
      expect(request.postDataBuffer()).toEqual(avatar);
      details.avatar_url = "/users/15/avatar";
      return route.fulfill({ status: 204, headers });
    }
    if (path === "/users/15/avatar")
      return route.fulfill({ body: avatar, contentType: "image/png", headers });
    if (path === "/users/me/details")
      return route.fulfill({ json: details, headers });
    if (path === "/auth/email-code/logout")
      return route.fulfill({ status: 204, headers });
    return route.fulfill({
      json: path === "/users/me" ? { id: 15, name: "Ali", email } : [],
      headers,
    });
  });

  await page.goto("http://127.0.0.1:5191/#/uye");
  await page.getByRole("textbox", { name: "Ad soyad" }).fill("Ali");
  await page.getByRole("textbox", { name: "E-posta", exact: true }).fill(email);
  for (const input of await page.locator('input[type="password"]').all()) await input.fill("Testing123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Ücretsiz üye ol" }).click();
  await expect(
    page.getByRole("heading", { name: "E-postanı doğrula" }),
  ).toBeVisible();
  const code = page.getByRole("textbox", { name: "Doğrulama kodu" });
  await code.fill("000000");
  await page.getByRole("button", { name: "Kodu doğrula" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Doğrulama geçersiz veya süresi dolmuş.",
  );
  await code.fill("012345");
  await page.getByRole("button", { name: "Kodu doğrula" }).click();
  await expect(page.getByRole("button", { name: "Profilini oluştur" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Profilini oluştur" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kayıt ekranına dön" })).toHaveCount(0);
  await page.getByRole("button", { name: "Profilini oluştur" }).click();
  await expect(page).toHaveURL(/#\/basla$/);
  await expect(page.getByRole("textbox", { name: "Ad soyad" })).toHaveValue(
    "Ali",
  );
  await page.getByLabel("Profil fotoğrafı (isteğe bağlı)").setInputFiles({
    name: "profil.png",
    mimeType: "image/png",
    buffer: avatar,
  });
  await expect(page.locator("main img.avatar")).toBeVisible();
  await page
    .getByRole("combobox", { name: "İl", exact: true })
    .selectOption("İzmir");
  const district = page.getByRole("combobox", { name: "İlçe", exact: true });
  await expect(district).toBeDisabled();
  await expect(district).toContainText("İlçeler yükleniyor");
  releaseDistricts();
  await expect(district).toBeEnabled();
  await district.selectOption("Bornova");
  await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
  await expect(page).toHaveURL(/#\/basla\/2$/);
  expect(districtRequests).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Profil menüsü" })).toBeVisible();
  await expect(page).toHaveURL(/#\/basla\/2$/);
  await page.goto("http://127.0.0.1:5191/#/profil/ben");
  await expect(page.locator(".profile-head")).toContainText("İzmir, Bornova");
  await expect(page.locator(".profile-head img.avatar")).toHaveAttribute(
    "src",
    /\/users\/15\/avatar/,
  );
  await page.reload();
  await expect(page.locator(".profile-head")).toContainText("İzmir, Bornova");
  await expect(page.locator(".profile-head img.avatar")).toHaveJSProperty("naturalWidth", 1);
  await page.getByRole("button", { name: "Profil menüsü" }).click();
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(
    page.getByRole("link", { name: "Giriş yap", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Giriş yap", exact: true }).click();
  await page.getByRole("textbox", { name: "E-posta", exact: true }).fill(email);
  await page.locator('input[type="password"]').fill("Testing123");
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page.getByRole("button", { name: "Profil menüsü" })).toBeVisible();
});

test("Kayıtlı e-posta doğrulanınca giriş ve şifre yenileme gösterilir", async ({ page }) => {
  const email = "ali@example.test";
  const challenge = "79eef4af-2fa7-4c99-9923-e67c7d6340cd";
  await page.addInitScript(({ email, challenge }) => {
    if (!location.hash.includes("dogrula")) return;
    sessionStorage.setItem("verificationEmail", email);
    sessionStorage.setItem("registrationChallenge", challenge);
  }, { email, challenge });
  await page.route("http://127.0.0.1:8199/auth/email-code/confirm", async (route) => {
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    expect(route.request().postDataJSON()).toEqual({ challenge_id: challenge, code: "012345" });
    return route.fulfill({ status: 409, json: { detail: { code: "email_already_registered" } }, headers });
  });
  await page.goto("http://127.0.0.1:5191/#/dogrula");
  await page.getByRole("textbox", { name: "Doğrulama kodu" }).fill("012345");
  await page.getByRole("button", { name: "Kodu doğrula" }).click();
  await expect(page.getByRole("alert")).toHaveText("Bu e-posta adresi zaten kayıtlı.");
  const card = page.locator(".narrow .paper");
  await expect(card.getByRole("link", { name: "Şifremi unuttum" })).toHaveAttribute("href", "#/unuttum");
  await expect(page.getByRole("textbox", { name: "Doğrulama kodu" })).toHaveCount(0);
  await card.getByRole("link", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/#\/giris$/);
  await expect(page.getByRole("textbox", { name: "E-posta", exact: true })).toHaveValue(email);
});

test("API bağlı sürümden örnek şifreyle kayıt ekranına geçilir", async ({
  page,
}) => {
  const apiCalls = [];
  await page.route("http://127.0.0.1:8199/**", (route) => {
    apiCalls.push(route.request().url());
    return route.abort();
  });
  await page.goto("http://127.0.0.1:5191/#/uye");
  await expect(
    page.getByRole("button", { name: "Ücretsiz üye ol" }),
  ).toBeVisible();
  await page.goto("http://127.0.0.1:5191/?ornek=1#/uye");
  await expect(page).toHaveURL(/\?ornek=1#\/uye$/);
  await expect(page.locator('input[type="password"]')).toHaveCount(2);
  await page.getByRole("textbox", { name: "Ad soyad" }).fill("Demo Üye");
  await page
    .getByRole("textbox", { name: "E-posta", exact: true })
    .fill("demo@example.test");
  for (const input of await page.locator('input[type="password"]').all())
    await input.fill("Demo1234");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Ücretsiz üye ol" }).click();
  await page.getByRole("button", { name: "Demo bağlantısını aç" }).click();
  await page.getByRole("button", { name: "Profilini oluştur" }).click();
  await expect(
    page.getByLabel("Profil fotoğrafı (isteğe bağlı)"),
  ).toBeVisible();
  expect(apiCalls).toEqual([]);
  await page.getByRole("link", { name: "Gerçek hesaba dön" }).click();
  await expect(
    page.getByRole("button", { name: "Giriş yap", exact: true }),
  ).toBeVisible();
});
