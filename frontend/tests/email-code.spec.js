import { expect, test } from "@playwright/test";

test("Üye ol ekranında e-posta kodu doğrulanınca profil açılır", async ({ page }) => {
  const email = "ali@example.test";
  const challenge = "79eef4af-2fa7-4c99-9923-e67c7d6340cd";
  const token = "a".repeat(43);
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
  };
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path === "/auth/email-code/request") {
      expect(request.postDataJSON()).toEqual({ email, name: "Ali" });
      return route.fulfill({ status: 202, json: { challenge_id: challenge }, headers });
    }
    if (path === "/auth/email-code/confirm") {
      const body = request.postDataJSON();
      expect(body.challenge_id).toBe(challenge);
      if (body.code !== "012345") return route.fulfill({ status: 400, headers });
      return route.fulfill({ json: { access_token: token }, headers });
    }
    if (path === "/users/me" || path === "/auth/email-code/logout") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
    }
    if (path === "/auth/email-code/logout") return route.fulfill({ status: 204, headers });
    return route.fulfill({ json: path === "/users/me" ? { id: 15, name: "Ali", email } : [], headers });
  });

  await page.goto("http://127.0.0.1:5191/#/uye");
  await page.getByRole("textbox", { name: "Ad soyad" }).fill("Ali");
  await page.getByRole("textbox", { name: "E-posta", exact: true }).fill(email);
  await page.getByRole("button", { name: "E-postama kod gönder" }).click();
  await expect(page.getByRole("heading", { name: "E-postanı doğrula" })).toBeVisible();
  const code = page.getByRole("textbox", { name: "Doğrulama kodu" });
  await code.fill("000000");
  await page.getByRole("button", { name: "Kodu doğrula" }).click();
  await expect(page.getByRole("alert")).toHaveText("Doğrulama geçersiz veya süresi dolmuş.");
  await code.fill("012345");
  await page.getByRole("button", { name: "Kodu doğrula" }).click();
  await expect(page).toHaveURL(/#\/basla$/);
  await expect(page.getByRole("textbox", { name: "Ad soyad" })).toHaveValue("Ali");
  await page.getByRole("button", { name: "Profil menüsü" }).click();
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("link", { name: "Giriş yap", exact: true })).toBeVisible();
});
