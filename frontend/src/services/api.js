const configuredApi = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
export const exampleMode =
  Boolean(configuredApi) &&
  new URLSearchParams(location.search).get("ornek") === "1";
export const apiBase = exampleMode ? "" : configuredApi;
export const localActors =
  Boolean(apiBase) && import.meta.env.VITE_LOCAL_DEMO_ACTORS === "true";
export const emailCodeAuth =
  Boolean(apiBase) && import.meta.env.VITE_EMAIL_CODE_AUTH === "true";
export const sessionKey = "emailCodeSession";
export const readSession = () => sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey);
export function clearSession() {
  sessionStorage.removeItem(sessionKey);
  localStorage.removeItem(sessionKey);
}

export function modeLink(path, useExamples = true) {
  const url = new URL(location.href);
  if (useExamples) url.searchParams.set("ornek", "1");
  else url.searchParams.delete("ornek");
  url.hash = path;
  return url.pathname + url.search + url.hash;
}

export async function apiRequest(path, method = "GET", payload, actor, { asBlob = false } = {}) {
  if (!apiBase) throw new Error("API bağlantısı ayarlanmadı.");
  const headers = {};
  const binary = payload instanceof Blob;
  if (payload !== undefined) headers["Content-Type"] = binary ? payload.type : "application/json";
  const token = emailCodeAuth && readSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!emailCodeAuth && localActors && actor)
    headers["X-Local-Demo-User"] = String(actor);
  const response = await fetch(apiBase + path, {
    method,
    headers,
    body: binary ? payload : JSON.stringify(payload),
    signal: AbortSignal.timeout(
      ["/auth/email-code/request", "/auth/password/register", "/auth/password/reset/request", "/users/me/email/request"].includes(path) ? 25000 : 10000,
    ),
  });
  if (!response.ok) {
    if (path === "/auth/email-code/confirm" && response.status === 409) {
      const conflict = await response.json().catch(() => null);
      if (conflict?.detail?.code === "email_already_registered") {
        const error = new Error("Bu e-posta adresi zaten kayıtlı.");
        error.code = conflict.detail.code;
        error.status = 409;
        throw error;
      }
    }
    const error = new Error(
      {
        400:
          path === "/auth/email-code/request"
            ? "E-posta adresini kontrol et."
            : "Doğrulama geçersiz veya süresi dolmuş.",
        401: path === "/auth/password/login" ? "E-posta veya şifre hatalı." : "Devam etmek için giriş yap.",
        403: ["/users/me/close", "/users/me/password", "/users/me/email/request"].includes(path)
          ? "Mevcut şifreni ve oturumunu kontrol et." : "Bu işlem için yetkin yok.",
        404: "Kayıt bulunamadı.",
        409: path === "/users/me/close" ? "Önce bekleyen tekliflerini ve devam eden takaslarını sonuçlandır."
          : path.startsWith("/users/me/email/") ? "Bu e-posta adresi kullanılamıyor." : path === "/exchanges"
          ? "Teklif gönderilemedi. İki ilanın da aktif olduğunu kontrol edip yeniden seç."
          : "İşlem kayıtla veya mevcut durumla çakışıyor.",
        413: "Gönderdiğin veri çok büyük. Görseller en fazla 3 MB olabilir.",
        414: "Arama adresi çok uzun. Daha kısa bir sorgu dene.",
        422: "Alanları kontrol et.",
        429: path.startsWith("/auth/")
          ? "Çok sık kimlik doğrulama isteği gönderdin. Biraz bekleyip tekrar dene."
          : "Çok sık işlem yaptın. Biraz bekleyip tekrar dene.",
        503: path.startsWith("/auth/email-code/")
          ? "E-posta hizmeti şu anda kullanılamıyor."
          : "Servis şu anda kullanılamıyor.",
      }[response.status] || "İstek başarısız.",
    );
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return;
  return asBlob ? response.blob() : response.json();
}
