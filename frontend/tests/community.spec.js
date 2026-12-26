import { expect, test } from "@playwright/test";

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
    const initialCheck = page.waitForResponse("http://127.0.0.1:8199/notifications?limit=1");
    await page.goto(`http://127.0.0.1:5191/#/${screen}`);
    await initialCheck;
    await expect(page.getByText(screen === "mesajlar" ? /Henüz konuşman yok/ : /Henüz takas teklifi yok/)).toBeVisible();
    received = true;
    await page.clock.fastForward(10000);
    await expect(page.getByRole("link", { name: "Halil" })).toBeVisible();
    if (screen === "takaslar") await expect(page.getByRole("button", { name: "Kabul et" })).toBeVisible();
  });
}

test("Bildirim okunur ve ilgili konuşmada yanıt gönderilir", async ({ page }) => {
  const created_at = "2026-01-01T12:00:00Z";
  const messages = [{ id: 1, sender_id: 21, body: "Merhaba Ali", created_at }];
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
    if (path === "/conversations/12/messages" && request.method() === "POST") {
      const { body } = request.postDataJSON();
      messages.unshift({ id: 2, sender_id: 15, body, created_at });
      return route.fulfill({ status: 201, headers, json: messages[0] });
    }
    const responses = {
      "/users/me": { id: 15, name: "Ali", email: "ali@example.test" },
      "/users/21": { id: 21, name: "Halil" },
      "/notifications": [notice],
      "/conversations": [{ id: 12, user_a_id: 15, user_b_id: 21, name: "Halil", last_message: "Merhaba Ali" }],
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
  await expect(page.getByRole("link", { name: "Halil" })).toBeVisible();
  await expect(page.getByRole("log").getByText("Merhaba Ali")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Konuşmalar" })).toContainText("Merhaba Ali");
  await expect(page.getByRole("log")).toHaveCSS("display", "flex");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("link", { name: "Konuşmalara dön" }).click();
  await expect(page.getByRole("link", { name: "Halil" })).toBeVisible();
  await page.getByRole("link", { name: "Halil" }).click();
  await expect(page.getByRole("log")).toBeVisible();
  await page.getByRole("textbox", { name: "Mesaj" }).fill("Merhaba Halil");
  await page.getByRole("button", { name: "Gönder" }).click();
  await expect(page.getByText("Merhaba Halil")).toBeVisible();
});
