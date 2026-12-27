import { expect, test } from "@playwright/test";

for (const action of ["accept", "reject"]) {
  test(`Takas kartından gönderilen mesajın içinden ${action} işlemi`, async ({ browser }) => {
    const proposal = {
      id: 4, sender_id: 15, receiver_id: 21, offered_service_id: 77, requested_service_id: 78,
      status: "pending", terms: "Karşılıklı hizmet takası", message: "Cumartesi",
    };
    const first = { id: 77, title: "İngilizce", owner: "Ali", type: "offered", description: "Konuşma pratiği" };
    const second = { id: 78, title: "Gitar", owner: "Halil", type: "offered", description: "Akustik gitar" };
    const messages = [];
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    };
    const root = "http://127.0.0.1:5191/#/";
    async function login(actor) {
      const page = await browser.newPage();
      await page.addInitScript((token) => sessionStorage.setItem("emailCodeSession", token), String(actor).repeat(22));
      await page.route("http://127.0.0.1:8199/**", async (route) => {
        const request = route.request();
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
        const path = new URL(request.url()).pathname;
        if (path === "/exchanges/4/messages") {
          expect(actor).toBe(15);
          const message = { id: 1, sender_id: 15, conversation_id: 12, exchange_id: 4,
            created_at: "2026-01-01T12:00:00Z", ...request.postDataJSON() };
          messages.push(message);
          return route.fulfill({ headers, json: message });
        }
        if (path === `/exchanges/4/${action}`) {
          expect(actor).toBe(21);
          proposal.status = action === "accept" ? "accepted" : "rejected";
          return route.fulfill({ headers, json: proposal });
        }
        const data = {
          "/users/me": { id: actor, name: actor === 15 ? "Ali" : "Halil" },
          "/users/21": { id: 21, name: "Halil" },
          "/users/15": { id: 15, name: "Ali" },
          "/users/me/services": [actor === 15 ? first : second],
          "/users/21/services": [second], "/users/15/services": [first],
          "/exchanges": [proposal], "/exchanges/4/details": { ...proposal, offered: first, requested: second },
          "/conversations": [{ id: 12, user_a_id: 15, user_b_id: 21, name: actor === 15 ? "Halil" : "Ali",
            last_message: messages[0]?.body, last_exchange_id: 4 }],
          "/conversations/12/messages": messages,
        };
        return route.fulfill({ headers, json: data[path] ?? [] });
      });
      return page;
    }
    const sender = await login(15);
    const receiver = await login(21);
    try {
      await sender.goto(root + "takaslar");
      await sender.getByText("Mesaj yaz", { exact: true }).click();
      await sender.getByLabel("Takas mesajı").fill("Saat üç uygun mu?");
      await sender.getByRole("button", { name: "Mesaj gönder" }).click();
      await sender.getByText("Konuşmayı aç").click();
      await sender.getByRole("button", { name: /Takas #4/ }).click();
      await expect(sender.getByRole("dialog")).toContainText("Cumartesi");
      await expect(sender.getByRole("button", { name: "Kabul et" })).toHaveCount(0);
      await receiver.goto(root + "mesajlar/12");
      await expect(receiver.getByRole("link", { name: "Ali profilini aç" })).toHaveAttribute("href", "#/profil/15");
      await expect(receiver.getByRole("log")).toContainText("Saat üç uygun mu?");
      await receiver.getByRole("button", { name: /Ali · Takas #4/ }).click();
      const dialog = receiver.getByRole("dialog");
      await expect(dialog).toContainText("Konuşma pratiği");
      await expect(dialog).toContainText("Akustik gitar");
      await dialog.getByRole("button", { name: action === "accept" ? "Kabul et" : "Reddet" }).click();
      await expect(dialog).toContainText(action === "accept" ? "Kabul edildi" : "Reddedildi");
      await dialog.getByText("Takaslarımda aç").click();
      await expect(receiver).toHaveURL(root + "takaslar/4");
      await expect(receiver.locator(".exchange-pair strong")).toHaveText(["İngilizce", "Gitar"]);
    } finally {
      await Promise.all([sender.close(), receiver.close()]);
    }
  });
}

for (const screen of ["mesajlar", "takaslar"]) {
  test(`Açık ${screen} ekranı yeni gelen kaydı kendiliğinden gösterir`, async ({ page }) => {
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
    };
    let received = false;
    await page.clock.install();
    await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "b".repeat(43)));
    await page.route("http://127.0.0.1:8199/**", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
      const path = new URL(request.url()).pathname;
      const responses = {
        "/users/me": { id: 15, name: "Ali", email: "ali@example.test" },
        "/users/21": { id: 21, name: "Halil" },
        "/notifications": received ? [{ id: 4 }] : [],
        "/conversations": received ? [{ id: 12, user_a_id: 15, user_b_id: 21 }] : [],
        "/exchanges": received ? [{
          id: 3, sender_id: 21, receiver_id: 15, status: "pending",
          offered_service_id: 77, requested_service_id: 78,
        }] : [],
      };
      return route.fulfill({ headers, json: responses[path] || [] });
    });
    const initialCheck = page.waitForResponse("http://127.0.0.1:8199/notifications?limit=1&activity=true");
    await page.goto(`http://127.0.0.1:5191/#/${screen}`);
    await initialCheck;
    await expect(page.getByText(screen === "mesajlar" ? /Henüz konuşman yok/ : /Henüz takas teklifi yok/)).toBeVisible();
    received = true;
    await page.clock.fastForward(10000);
    const contact = screen === "mesajlar" ? page.locator(".inbox-links") : page.locator("main");
    await expect(contact.getByRole("link", { name: "Halil" })).toBeVisible();
    if (screen === "takaslar") await expect(page.getByRole("button", { name: "Kabul et" })).toBeVisible();
  });
}

test("Demo bildirimleri filtrelenir ve zil sayacı güncellenir", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("demo", "1"));
  await page.goto("/");
  await page.getByRole("button", { name: "Bildirimler, 2 okunmamış" }).click();
  await page.getByRole("button", { name: "Okunmamış", exact: true }).click();
  const mark = page.getByRole("button", { name: "Okundu olarak işaretle" });
  await expect(mark).toHaveCount(2);
  await mark.first().click();
  await expect(page.getByRole("button", { name: "Bildirimler, 1 okunmamış" })).toBeVisible();
  await mark.click();
  await expect(page.getByText("Okunmamış bildirimin yok.")).toBeVisible();
  await page.getByRole("button", { name: "Tümü", exact: true }).click();
  await expect(page.getByText("Yeni değerlendirme aldın")).toBeVisible();
});

test("Takas bildirimleri listeyi, değerlendirme bildirimi ilgili yorumu açar", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("demo", "1"));
  await page.goto("/#/bildirimler");
  await page.getByRole("link", { name: "Takas tamamlandı" }).click();
  await expect(page).toHaveURL(/#\/takaslar$/);
  await expect(page.getByRole("heading", { name: "Takaslarım" })).toBeVisible();
  await expect(page.getByText("Bildirimlere dön")).toHaveCount(0);
  await page.goBack();
  await page.getByRole("link", { name: "Yeni değerlendirme aldın" }).click();
  await expect(page.locator(".review")).toContainText("Selin Aydın");
  await expect(page.locator(".review")).toBeInViewport();
  await page.getByText("Tüm değerlendirmeler").click();
  await expect(page.getByText("Takas arkadaşları ne diyor?")).toBeVisible();
});

test("Bildirim yalnızca yayımlanmış yorumu gösterir ve doğru takasa bağlanır", async ({ page }) => {
  const created_at = "2026-01-01T12:00:00Z";
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.addInitScript(() => sessionStorage.setItem("emailCodeSession", "b".repeat(43)));
  await page.route("http://127.0.0.1:8199/**", route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(route.request().url()).pathname;
    const responses = {
      "/users/me": { id: 15, name: "Nesibe" },
      "/users/15": { id: 15, name: "Nesibe" },
      "/users/21": { id: 21, name: "Ece" },
      "/notifications": [
        { id: 3, kind: "review_received", exchange_id: 31, created_at },
        { id: 2, kind: "review_received", exchange_id: 30, created_at },
        { id: 1, kind: "exchange_completed", exchange_id: 30, created_at },
      ],
      "/users/15/reviews": [{ id: 8, exchange_id: 30, reviewer_id: 21, rating: 4, comment: "Çok faydalıydı" }],
    };
    return route.fulfill({ headers, json: responses[path] || [] });
  });
  await page.goto("http://127.0.0.1:5191/#/bildirimler");
  await expect(page.getByText("4/5 · Çok faydalıydı")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Takas tamamlandı" })).toHaveAttribute("href", "#/takaslar");
  await page.getByRole("link", { name: "Yeni değerlendirme aldın" }).first().click();
  await expect(page.getByText("Takasa git ve değerlendir")).toHaveAttribute("href", "#/takaslar/31");
  await expect(page.locator(".review")).toHaveCount(0);
});

test("Bildirim okunur ve ilgili konuşmada yanıt gönderilir", async ({ page }) => {
  const created_at = "2026-01-01T12:00:00Z";
  const messages = [{ id: 1, sender_id: 21, body: "Merhaba Ali", created_at }];
  const photo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=", "base64");
  const notice = { id: 5, kind: "message", message_id: 1, conversation_id: 12, created_at };
  const token = "b".repeat(43);
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  };
  await page.addInitScript((value) => sessionStorage.setItem("emailCodeSession", value), token);
  await page.route("http://127.0.0.1:8199/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname;
    if (["/notifications", "/notifications/5/read", "/conversations/12/messages"].includes(path))
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
    if (path === "/notifications/5/read") {
      expect(request.method()).toBe("PATCH");
      notice.read_at = created_at;
      return route.fulfill({ headers, json: notice });
    }
    if (path === "/conversations/12/images" || path === "/conversations/12/messages/3/image") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      if (request.method() === "GET") return route.fulfill({ headers, body: photo, contentType: "image/png" });
      expect(request.postDataBuffer()).toEqual(photo);
      messages.unshift({ id: 3, sender_id: 15, body: "Fotoğraf", created_at, has_image: true });
      return route.fulfill({ status: 201, headers, json: messages[0] });
    }
    if (path === "/conversations/12/messages" && request.method() === "POST") {
      const { body } = request.postDataJSON();
      messages.unshift({ id: 2, sender_id: 15, body, created_at });
      return route.fulfill({ status: 201, headers, json: messages[0] });
    }
    const responses = {
      "/users/me": { id: 15, name: "Ali", email: "ali@example.test" },
      "/users/21": { id: 21, name: "Halil" },
      "/notifications": [notice],
      "/conversations": [{ id: 12, user_a_id: 15, user_b_id: 21, name: "Halil", last_message: "Merhaba Ali", avatar_url: "/users/21/avatar" }],
      "/conversations/12/messages": messages,
    };
    return route.fulfill({ headers, json: responses[path] || [] });
  });
  await page.goto("http://127.0.0.1:5191/#/bildirimler");
  const markRead = page.getByRole("button", { name: "Okundu olarak işaretle" });
  await markRead.click();
  const noticeLink = page.getByRole("link", { name: "Yeni mesaj" });
  await expect(noticeLink).toBeVisible();
  await expect(markRead).toHaveCount(0);
  await noticeLink.click();
  await expect(page.getByRole("link", { name: "Halil", exact: true })).toBeVisible();
  await expect(page.getByRole("log").getByText("Merhaba Ali")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Konuşmalar" })).toContainText("Merhaba Ali");
  await expect(page.getByRole("log")).toHaveCSS("display", "flex");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("link", { name: "Konuşmalara dön" }).click();
  await expect(page.getByRole("link", { name: "Halil", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Halil", exact: true }).click();
  await expect(page.getByRole("log")).toBeVisible();
  await page.getByRole("textbox", { name: "Mesaj" }).fill("Merhaba Halil");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText("Merhaba Halil")).toBeVisible();
  const picker = page.locator(".inbox-composer input[type=file]");
  const file = { name: "foto.png", mimeType: "image/png", buffer: photo };
  await picker.setInputFiles(file);
  await expect(page.getByAltText("Seçilen fotoğraf")).toBeVisible();
  await page.getByRole("button", { name: "Fotoğrafı kaldır" }).click();
  await expect(page.getByAltText("Seçilen fotoğraf")).toHaveCount(0);
  await picker.setInputFiles(file);
  await page.getByRole("button", { name: "Gönder" }).click();
  await page.getByRole("button", { name: "Fotoğrafı büyüt" }).click();
  const image = page.getByRole("dialog").getByAltText("Mesaj fotoğrafı");
  await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Halil profilini aç" }).click();
  await expect(page).toHaveURL(/#\/profil\/21$/);
  await expect(page.locator(".profile-head h1")).toHaveText("Halil");
});
