import { test, expect } from "@playwright/test";
import { profileContent } from "../src/services/profileService.js";

test("Profilde yalnız aktif hizmetler ve yayımlanmış yorumlar sayılır", () => {
  const data = profileContent(
    {
      offered: [{ title: "Logo" }, { active: false }],
      wanted: [],
      reviews: [
        { published: false, text: "Özel" },
        { published: true, text: "Açık" },
      ],
    },
    true,
  );
  expect(data.offers).toHaveLength(1);
  expect(data.reviews.map((r) => r.text)).toEqual(["Açık"]);
});
test("Profil sekmeleri, misafir işlemleri ve hizmet sahibi", async ({
  page,
}) => {
  await page.goto("/#/profil/0");
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(3);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await tabs.first().press("ArrowRight");
  await expect(page.getByRole("tabpanel")).toContainText("Öncelik");
  await tabs.nth(1).press("Home");
  for (const name of [
    "Mesaj gönder",
    "Takas teklifi gönder",
    "Kullanıcıyı engelle",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("dialog")).toContainText("Önce giriş yap");
    await page.keyboard.press("Escape");
  }
  await page.getByText("Hizmeti incele").nth(1).click();
  await expect(page.locator("h1")).toHaveText("Dijital illüstrasyon");
  await expect(page.getByText("Örnek çalışma 2", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Örnek çalışma 1", { exact: true })).toHaveCount(0);
  await expect(page.locator("main")).toContainText("Elif Yılmaz");
  await expect(page.locator(".detail-overview")).toContainText("4.9/5");
  await expect(page.locator(".detail-overview")).toContainText("Mesaj gönder");
  await expect(page.locator(".detail-overview")).toContainText("Profili incele");
  await page.getByRole("radio").nth(1).check();
  await expect(page.locator(".detail-side").last()).toContainText("Gitar");
  for (const width of [1200, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const sizes = await page.locator(".detail-side").evaluateAll((cards) =>
      cards.map((card) => [card.offsetWidth, card.offsetHeight]),
    );
    expect(sizes[0]).toEqual(sizes[1]);
  }
  await expect(page.locator(".detail img")).toHaveCount(0);
  await expect(page.getByText("Hizmet hakkında")).toHaveCount(0);
  await expect(page.getByText("Kullanıcıyı engelle")).toHaveCount(0);
  await page.getByRole("button", { name: "Hizmeti şikâyet et" }).click();
  await expect(page.getByRole("dialog")).toContainText("Önce giriş yap");
});
test("Kendi profili, şikâyet ve engelleme onayı", async ({ page }) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByLabel("Profil menüsü").click();
  await page.getByText("Profilim", { exact: true }).click();
  await expect(page.locator(".profile-head")).toContainText("Profili düzenle");
  const share = page.getByRole("button", { name: "Profili paylaş" });
  await expect(share).toHaveText("");
  await share.click();
  await expect(page.locator("dialog")).toContainText("Demo profilin");
  await page.keyboard.press("Escape");
  await expect(page.locator("main")).not.toContainText(
    /Mesaj gönder|Takas teklifi gönder|Kullanıcıyı engelle|demo@example/,
  );
  const matches = page.getByRole("link", { name: "AI eşleşmelerimi gör" });
  await matches.click();
  await expect(page).toHaveURL(/#\/eslesmeler$/);
  await page.goto("/#/profil/0");
  await expect(share).toBeVisible();
  await expect(matches).toHaveCount(0);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Kullanıcıyı şikâyet et");
  await page.getByLabel("Şikâyet nedeni").selectOption("Spam");
  await click("Gönder");
  await expect(page.locator("dialog")).toContainText("Demo şikâyet");
  await page.keyboard.press("Escape");
  await click("Kullanıcıyı engelle");
  await click("Vazgeç");
  await click("Kullanıcıyı engelle");
  await click("Engelle");
  await page.reload();
  await expect(page.locator("main")).toContainText("engelledin");
  await page.goto("/#/hizmet/0");
  await expect(page.locator("main")).toContainText("erişilemiyor");
});
