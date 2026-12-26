import { test, expect } from "@playwright/test";
import { buildCatalog } from "../src/discoverCatalog.js";
import { people } from "../src/data.js";

test("Arama örnekleri yazılıp silinir ve gerçek aramayı etkilemez", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const start = new Date("2026-01-01T12:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto("/#/kesfet");
  const label = "Hizmet veya kişi ara";
  const input = page.getByLabel(label);
  await expect(input).toBeVisible();
  await page.clock.runFor(2400);
  await expect(input).toHaveAttribute("placeholder", "Logo Tasarımı");
  await page.clock.runFor(1600);
  await expect(input).toHaveAttribute("placeholder", /^Logo/);
  await expect(input).not.toHaveAttribute("placeholder", "Logo Tasarımı");
  await page.clock.runFor(1600);
  await expect(input).toHaveAttribute("placeholder", /^Gitar/);
  await expect(input).toHaveValue("");
  await expect(page.locator(".service-directory")).toBeVisible();
  await input.focus();
  await page.clock.runFor(2000);
  await expect(input).toHaveAttribute("placeholder", label);
  await input.fill("Python");
  await input.blur();
  await page.clock.runFor(2000);
  await expect(input).toHaveValue("Python");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await input.clear();
  await input.blur();
  await page.clock.runFor(2000);
  await expect(input).toHaveAttribute("placeholder", label);
});

test("Katalog kimlikleri benzersiz ve eski ilanların tümü eşleşiyor", () => {
  const catalog = buildCatalog();
  expect(new Set(catalog.services.map((s) => s.id)).size).toBe(
    catalog.services.length,
  );
  for (const p of people)
    expect(catalog.serviceFor(p)?.categoryIds, p.title).toContain(p.cat);
  expect(catalog.services).toHaveLength(224);
  expect(new Set(catalog.services.map((s) => s.slug)).size).toBe(224);
  expect(catalog.findByName("Oyun Ablası").categoryIds).toHaveLength(2);
  for (const [alias, name] of [
    ["Ürün Fotoğraf Çekimi", "Ürün Fotoğrafçılığı"],
    ["Fotoğrafçı", "Fotoğrafçılık"],
    ["Video Editörü", "Video Düzenleme"],
    ["Video Kurgu", "Video Montaj"],
  ])
    expect(catalog.findByName(alias)?.name).toBe(name);
});

test("Kategoriler, klavye, sütun düzeni ve boş sonuçlar", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/#/kesfet");
  const groups = page.locator(".service-directory section");
  await expect(groups).toHaveCount(13);
  await expect(page.locator(".person")).toHaveCount(0);
  await expect(page.getByLabel("Sıralama")).toHaveCount(0);
  const samples = [
    "Matematik Özel Ders",
    "Logo Tasarımı",
    "Python Programlama",
    "IELTS Hazırlık",
    "Bateri Eğitimi",
    "Ev Düzenleme",
    "Kısa Film Çekimi",
    "Kitap Kulübü",
    "Oto Bakım",
    "Protez Tırnak Yapımı",
    "Köpek Eğitimi",
    "Online Diyetisyen",
    "Yabancı Çalışma İzni",
  ];
  for (const [i, name] of samples.entries())
    await expect(groups.nth(i)).toContainText(name);
  const slider = page.locator(".category-slider .scroll");
  await page.getByLabel("Kategorileri sağa kaydır").click();
  await expect
    .poll(() => slider.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await slider.getByText("Tümü").press("End");
  await page.keyboard.press("Enter");
  await expect(groups).toHaveText([/Diğer/]);
  await slider.getByText("Oto ve Araç").click();
  await expect(groups).toHaveCount(1);
  const links = page.locator(".service-links a");
  await expect(links).toHaveCount(29);
  for (const [width, n] of [
    [1280, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 850 });
    await expect
      .poll(() =>
        links.evaluateAll(
          (els) => new Set(els.map((el) => el.offsetLeft)).size,
        ),
      )
      .toBe(n);
    if (n === 3)
      expect(
        await links.evaluateAll((els) =>
          els
            .filter((el) => el.offsetTop === els[0].offsetTop)
            .map((el) => el.textContent),
        ),
      ).toEqual(["Araç Bakım", "Motor Rektifiye", "Oto Kuaför"]);
  }
  await links.first().click();
  await expect(
    page.getByText("Bu hizmeti sunan kullanıcı henüz bulunmuyor."),
  ).toBeVisible();
  await page.getByText("Başka hizmetleri keşfet").click();
  await expect(groups).toHaveCount(13);
  expect(errors).toEqual([]);
});

test("Hizmet, geri dönüş, filtre, sıralama ve öneri", async ({ page }) => {
  await page.goto("/#/kesfet?cat=2");
  await page.getByRole("link", { name: "Web Sitesi Geliştirme" }).click();
  await expect(page.locator(".person")).toHaveCount(1);
  await expect(page.locator(".person")).toContainText("Emre Aydın");
  await page.getByLabel("Sıralama").selectOption("A–Z");
  await page.getByText("Filtreler", { exact: true }).click();
  await page.locator("dialog select").first().selectOption("İzmir");
  await page.getByText("Sonuçları göster").click();
  await expect(page.getByText("0 sonuç")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Sıralama")).toHaveValue("A–Z");
  await expect(page.getByText("0 sonuç")).toBeVisible();
  await page.locator(".badge").filter({ hasText: "İzmir" }).click();
  await expect(page.getByText("1 sonuç")).toBeVisible();
  await page.getByText("Geri dön", { exact: true }).click();
  await expect(page.locator(".service-directory h3")).toHaveText("Teknoloji");
  await page.getByLabel("Hizmet veya kişi ara").fill("Python");
  await page
    .locator(".suggest")
    .getByText("Python Programlama", { exact: true })
    .click();
  await expect(page.locator(".person")).toContainText("Deniz Aslan");
  await page.getByText("Hizmeti incele").click();
  await page.getByText("Profili incele").click();
  await expect(page).toHaveURL(/profil\/9/);
});

test("Keşfet sonraki sayfa için fazladan profil yüklemez ve filtreleri korur", async ({ page }) => {
  const owners = new Set();
  const listings = Array.from({ length: 13 }, (_, i) => ({
    id: i + 1, user_id: i + 1, type: "offered", skill_id: 7, description: "Web tasarımı",
  }));
  await page.route("http://127.0.0.1:8199/**", (route) => {
    const url = new URL(route.request().url());
    const owner = url.pathname.match(/^\/users\/(\d+)$/);
    if (owner) owners.add(owner[1]);
    const data = {
      "/skills": [{ id: 7, name: "Web design" }],
      "/cities": [{ id: 35, name: "İzmir" }],
      "/cities/35/districts": [{ id: 52, name: "Bornova" }],
      "/search": listings.slice(Number(url.searchParams.get("offset"))),
    };
    return route.fulfill({
      json: owner ? { id: Number(owner[1]), name: "Üye " + owner[1] } : data[url.pathname] ?? [],
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("http://127.0.0.1:5190/#/kesfet?q=web&city=İzmir&district=Bornova");
  await expect(page.locator(".person")).toHaveCount(12);
  expect(owners.size).toBe(12);
  expect(owners.has("13")).toBe(false);
  await page.getByRole("button", { name: "Sonraki", exact: true }).click();
  await expect(page.locator(".person")).toHaveCount(1);
  const request = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === "/search" && url.searchParams.get("district_id") === "52"
      && url.searchParams.get("offset") === "12";
  });
  await page.reload();
  await request;
  await expect(page.locator(".person")).toContainText("Üye 13");
});

test("API ilanları skill_id ile ayrılır ve sıralama demo verisine geçmez", async ({
  page,
}) => {
  const listings = [7, 8, 9, 10].map((id) => ({
    id,
    user_id: 20,
    type: "offered",
    skill_id: id,
    description: "Web design",
  }));
  await page.route("http://127.0.0.1:8199/**", (route) => {
    const data = {
      "/skills": [
        { id: 7, name: "Web design" },
        { id: 8, name: "Photography" },
        { id: 9, name: "Oyun Ablası" },
        { id: 10, name: "Köpek Eğitimi" },
      ],
      "/search": listings,
      "/users/20": { id: 20, name: "API Üyesi" },
      "/users/20/services": listings,
    };
    return route.fulfill({
      json: data[new URL(route.request().url()).pathname] ?? [],
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.goto("http://127.0.0.1:5190/#/kesfet");
  await page.getByText("Web Arayüz Tasarımı", { exact: true }).click();
  await page.getByLabel("Sıralama").selectOption("En yüksek puan");
  await expect(page.locator(".person")).toHaveCount(1);
  await expect(page.locator(".person")).toContainText("API Üyesi");
  await expect(page.getByText("Hizmeti incele")).toHaveAttribute(
    "href",
    "#/hizmet/20?service=7",
  );
  for (const [category, service, id] of [
    ["Sağlıklı Yaşam", "Oyun Ablası", 9],
    ["Diğer", "Oyun Ablası", 9],
    ["Evcil Hayvanlar", "Köpek Eğitimi", 10],
  ]) {
    await page.getByRole("button", { name: category, exact: true }).click();
    await page.getByRole("link", { name: service, exact: true }).click();
    await expect(page.locator(".result-heading h2")).toHaveText(
      category + " > " + service,
    );
    await expect(page.locator(".person")).toHaveCount(1);
    await expect(page.getByText("Hizmeti incele")).toHaveAttribute(
      "href",
      "#/hizmet/20?service=" + id,
    );
  }
});

test("Yeni kategoriler, ekran boyutları ve alternatif hizmet adları", async ({
  page,
}) => {
  await page.goto("/#/kesfet");
  const slider = page.locator(".category-slider .scroll");
  await expect(slider.locator("button")).toHaveText([
    "Tümü",
    "Eğitim",
    "Tasarım",
    "Teknoloji",
    "Yabancı Dil",
    "Müzik ve Sanat",
    "Günlük Yaşam",
    "Fotoğraf ve Video",
    "Sosyal Etkinlikler",
    "Oto ve Araç",
    "Güzellik",
    "Evcil Hayvanlar",
    "Sağlıklı Yaşam",
    "Diğer",
  ]);
  for (const [width, columns] of [
    [1280, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 850 });
    for (const [name, count] of [
      ["Güzellik", 12],
      ["Evcil Hayvanlar", 14],
      ["Sağlıklı Yaşam", 24],
      ["Diğer", 20],
      ["Fotoğraf ve Video", 25],
    ]) {
      await slider.getByText(name, { exact: true }).click();
      const links = page.locator(".service-links a");
      await expect(links).toHaveCount(count);
      expect(
        await links.evaluateAll(
          (els) => new Set(els.map((el) => el.offsetLeft)).size,
        ),
      ).toBe(columns);
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  const input = page.getByLabel("Hizmet veya kişi ara");
  await input.fill("Köpek Eğitimi");
  await page
    .locator(".suggest")
    .getByText("Köpek Eğitimi", { exact: true })
    .click();
  await expect(
    page.getByText("Bu hizmeti sunan kullanıcı henüz bulunmuyor."),
  ).toBeVisible();
  await input.fill("Ürün Fotoğraf Çekimi");
  await page
    .locator(".suggest")
    .getByText("Ürün Fotoğrafçılığı", { exact: true })
    .click();
  await expect(page.locator(".person")).toContainText("Ece Deniz");
});
