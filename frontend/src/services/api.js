export const apiBase = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
export const localActors = import.meta.env.VITE_LOCAL_DEMO_ACTORS === "true";
export const emailCodeAuth = import.meta.env.VITE_EMAIL_CODE_AUTH === "true";
export const sessionKey = "emailCodeSession";

export async function apiRequest(path, method = "GET", payload, actor) {
  if (!apiBase) throw new Error("API bağlantısı ayarlanmadı.");
  const headers = {};
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  const token = emailCodeAuth && sessionStorage.getItem(sessionKey);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!emailCodeAuth && localActors && actor) headers["X-Local-Demo-User"] = String(actor);
  const response = await fetch(apiBase + path, {
    method,
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(path === "/auth/email-code/request" ? 25000 : 10000),
  });
  if (!response.ok) {
    const error = new Error(
      {
        400: path === "/auth/email-code/request" ? "E-posta adresini kontrol et." : "Doğrulama geçersiz veya süresi dolmuş.",
        401: "Devam etmek için giriş yap.",
        403: "Bu işlem için yetkin yok.",
        404: "Kayıt bulunamadı.",
        409: "İşlem kayıtla veya mevcut durumla çakışıyor.",
        422: "Alanları kontrol et.",
        429: "Çok sık kod istendi. Biraz bekleyip tekrar dene.",
        503: path.startsWith("/auth/email-code/") ? "E-posta hizmeti şu anda kullanılamıyor." : "Servis şu anda kullanılamıyor.",
      }[response.status] || "İstek başarısız.",
    );
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}
