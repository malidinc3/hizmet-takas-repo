import { test, expect } from "@playwright/test";

test("Alt kategori ana kategoriyle değişir ve ihtiyaç düzenlenirken korunur", async ({ page }) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.goto("/#/basla/3");
  const category = page.getByRole("combobox", { name: "Kategori", exact: true });
  const subcategory = page.getByLabel("Alt kategori");
  await category.selectOption("Eğitim");
  await subcategory.selectOption({ label: "Matematik Özel Ders" });
  await category.selectOption("Müzik ve sanat");
  await expect(subcategory).toHaveValue("");
  await expect(subcategory.getByRole("option", { name: "Matematik Özel Ders" })).toHaveCount(0);
  await subcategory.selectOption({ label: "Gitar Eğitimi" });
  await page.getByLabel("Açıklama").fill("Başlangıç seviyesinde ders arıyorum.");
  await page.getByRole("button", { name: "İhtiyaç ekle" }).click();
  await expect(page.locator("main .service-item h3")).toHaveText("Gitar Eğitimi");
  await page.reload();
  await page.getByRole("button", { name: "Düzenle" }).click();
  await expect(subcategory.locator("option:checked")).toHaveText("Gitar Eğitimi");
});

test("Tanıtımı kaydedip hizmet ve ihtiyaçları sonraya bırakma", async ({ page }) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByText("Profilimi düzenle").click();
  await page.getByLabel("Ad soyad").fill("Nesibe");
  await page.locator("textarea").fill("Tasarım yapıyorum.");
  const later = page.getByRole("button", { name: "Daha sonra tamamla" });
  await expect(page.getByText("Adımı atla")).toHaveCount(0);
  await later.click();
  await expect(page).toHaveURL(/#\/$/);
  await page.reload();
  await page.getByText("Profilimi düzenle").click();
  await expect(page.getByLabel("Ad soyad")).toHaveValue("Nesibe");
  await expect(page.locator("textarea")).toHaveValue("Tasarım yapıyorum.");
  for (const step of [2, 3]) {
    await page.goto("/#/basla/" + step);
    await page.locator("select").first().selectOption("Eğitim");
    await page.getByLabel("Alt kategori").selectOption("other");
    await page.getByLabel("Hizmet adı").fill("Taslak");
    await later.click();
    await expect(page).toHaveURL(/#\/$/);
  }
  await page.goto("/#/profil/ben");
  await expect(page.getByText("Hizmetler (0)")).toBeVisible();
  await expect(page.getByText("İhtiyaçlar (0)")).toBeVisible();
});

test("Üyelikte yalnızca sunulan hizmetler numaralanır", async ({ page }) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByText("Profilimi düzenle").click();
  await page.getByText("Kaydet ve devam et").click();
  await expect(page.locator("main h1")).toHaveText("Hizmet ekle");
  for (const title of ["Gitar", "Piyano", "Keman"]) {
    await page.locator("select").first().selectOption("Müzik ve sanat");
    await page.getByLabel("Alt kategori").selectOption("other");
    await page.getByLabel("Hizmet adı").fill(title);
    await page.locator("textarea").fill("Ders veriyorum.");
    await page.getByRole("button", { name: "Yeni hizmet ekle" }).click();
  }
  const services = page.locator("main .service-item h3");
  const numbers = page.locator("main .service-number");
  await expect(numbers).toHaveText(["1. Hizmet", "2. Hizmet", "3. Hizmet"]);
  await expect(numbers.first()).toHaveCSS("font-size", "12px");
  await expect(services).toHaveText(["Gitar", "Piyano", "Keman"]);
  await page.getByRole("button", { name: "Sil", exact: true }).nth(1).click();
  await page.getByText("Evet, sil").click();
  await expect(numbers).toHaveText(["1. Hizmet", "2. Hizmet"]);
  await expect(services).toHaveText(["Gitar", "Keman"]);
  await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
  await page.locator("select").first().selectOption("Müzik ve sanat");
  await page.getByLabel("Alt kategori").selectOption("other");
  await page.getByLabel("Hizmet adı").fill("Resim");
  await page.locator("textarea").fill("Ders almak istiyorum.");
  await page.getByRole("button", { name: "İhtiyaç ekle" }).click();
  await expect(page.locator("main .service-item h3")).toHaveText("Resim");
});

test("Kaydet ve devam et son hizmeti ve ihtiyacı bir kez kaydeder", async ({
  page,
}) => {
  await page.goto("/#/giris");
  await page.locator("form input[type=email]").fill("demo@example.test");
  await page.locator("input[type=password]").fill("Demo1234");
  await page.locator("form .btn").click();
  await page.getByText("Profilimi düzenle").click();
  await page.getByText("Kaydet ve devam et").click();
  const advance = () =>
    page.getByText("Kaydet ve devam et", { exact: true }).click();
  for (const title of ["Gitar dersi", "Keratin bakımı"]) {
    await page.locator("select").first().selectOption("Günlük yaşam");
    await page.getByLabel("Alt kategori").selectOption("other");
    await page.getByLabel("Hizmet adı").fill(title);
    await advance();
    await expect(page.getByLabel("Hizmet adı")).toHaveValue(title);
    await page.locator("textarea").fill("Örnek açıklama");
    await advance();
  }
  await expect(page.getByText("Hazırsın!")).toBeVisible();
  await page.reload();
  await page.getByLabel("Profil menüsü").click();
  await page.getByText("Profilim", { exact: true }).click();
  await expect(page.getByText("Hizmetler (1)")).toBeVisible();
  await page.getByText("İhtiyaçlar (1)").click();
  await expect(page.getByText("Keratin bakımı", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keratin bakımı işlemleri" }).click();
  await page.getByRole("button", { name: "Düzenle", exact: true }).click();
  await page.getByLabel("Aranan hizmet adı").fill("Keratin bakımı güncel");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(
    page.getByText("Keratin bakımı güncel", { exact: false }),
  ).toBeVisible();
  await page.goto("/#/profil/ben?tab=1");
  await expect(page.getByText("İhtiyaçlar (1)")).toBeVisible();
});
