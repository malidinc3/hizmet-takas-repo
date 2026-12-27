import { test, expect } from "@playwright/test";

const routes = ["hakkimizda", "nasil-calisir", "iletisim", "sss", "gizlilik-politikasi", "kullanim-kosullari", "kvkk"];

test("Footer bağlantıları doğrudan ve aynı sekmede açılır", async ({ page }) => {
  await page.goto("/");
  const links = page.locator("footer .footlinks a");
  await expect(links).toHaveCount(7);
  await expect(page.locator("footer .footer-mail")).toHaveAttribute("href", "mailto:hizmettakasi@gmail.com");
  for (const path of routes) {
    await page.locator(`footer a[href="/#/${path}"]`).click();
    await expect(page).toHaveURL(new RegExp("#/" + path + "$"));
    await expect(page.locator(".info-page h1")).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".info-copy")).toBeVisible();
  }
  await page.goBack();
  await expect(page).toHaveURL(/#\/kullanim-kosullari$/);
  await page.goForward();
  await expect(page).toHaveURL(/#\/kvkk$/);
  await expect(page.locator(".info-contents a")).toHaveCount(11);
  await page.locator(".info-contents a").nth(4).click();
  await expect(page.locator("#info-5")).toBeFocused();
  await expect(page.locator("#info-5")).toBeInViewport();
});

test("Mobil bilgi sayfaları, adımlar, iletişim ve klavyeyle SSS", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of routes) {
    await page.goto("/#/" + path);
    await expect(page.locator(".info-trail [aria-current]")).toHaveText(
      await page.locator(`footer a[href="/#/${path}"]`).innerText()
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    if (["hakkimizda", "nasil-calisir"].includes(path)) {
      await expect(page.locator(".info-copy").getByRole("link", { name: /Topluluğa katıl|Hizmetleri keşfet/ })).toHaveCount(0);
    }
  }
  await page.goto("/#/nasil-calisir");
  await expect(page.locator(".info-step")).toHaveCount(5);
  await page.goto("/#/iletisim");
  await expect(page.getByRole("link", { name: "E-posta gönder" })).toHaveAttribute("href", "mailto:hizmettakasi@gmail.com");
  await page.goto("/#/sss");
  await expect(page.locator("summary")).toHaveCount(15);
  const first = page.locator("summary").first();
  await first.press("Enter");
  await expect(page.locator("details[open]")).toHaveCount(1);
  await first.press("Space");
  await expect(page.locator("details[open]")).toHaveCount(0);
});

for (const path of ["uye", "giris"]) {
  test(`${path} formu KVKK okunurken korunur`, async ({ page }) => {
    await page.goto("/#/" + path);
    const form = page.locator("main form");
    await form.locator("[name=email]").fill("sample@example.test");
    await form.locator("[name=password]").fill("Testing1");
    if (path === "uye") {
      await form.locator("[name=name]").fill("Yerel Test");
      await form.locator("[name=password-confirmation]").fill("Testing1");
      await form.locator("input[type=checkbox]").check();
      await expect(page.locator(".auth-info a")).toHaveCount(3);
    }
    for (const link of await page.locator(".auth-info a").all()) {
      const target = await link.getAttribute("href");
      const popup = page.waitForEvent("popup");
      await link.click();
      const info = await popup;
      await expect(info).toHaveURL(new URL(target, page.url()).href);
      await expect(info.locator(".info-page h1")).toBeVisible();
      if (target === "/#/kvkk") await expect(info.locator(".info-copy section")).toHaveCount(11);
      await info.close();
    }
    await expect(form.locator("[name=email]")).toHaveValue("sample@example.test");
    await expect(form.locator("[name=password]")).toHaveValue("Testing1");
    if (path === "uye") await expect(form.locator("input[type=checkbox]")).toBeChecked();
  });
}
