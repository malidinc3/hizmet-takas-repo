# Frontend

Owner: Nesibe. Framework and tooling TBD.

Planned screens: demo user, profile, offered/wanted services, search, reciprocal matches, exchange proposals and status, reviews.
Use the [API contract](../docs/api-design.md) for screens backed by mock data. The Profile, Services and Search APIs can be tried in [local Swagger](http://127.0.0.1:8000/docs) when their backend code is present on the running branch. Agree API base URL, CORS origins and authentication with the backend team.

## Nesibe — Frontend ve API entegrasyonu

- E-posta doğrulama ekranında `POST /auth/email-verification/request` için `202` geldiğinde genel bir bilgilendirme göster. `/verify-email` sayfasında bağlantının `#token` değerini oku ve kullanıcı onaylayınca `POST /auth/email-verification/confirm` çağrısını yap. `204` başarı, `400` yeniden bağlantı isteme durumudur. [E-posta doğrulama sözleşmesi](../docs/api-design.md#e-posta-doğrulama)

- Hizmet formundaki beceri seçeneklerini `GET /skills` yanıtından al. İlan oluştururken `skill_id`, `type` (`offered` veya `wanted`) ve `description` gönder. İlanın `user_id` alanını sunucu belirler.
- Genel kullanıcı profili `id`, `name` ve `bio` döndürür. Kendi profil yanıtında ayrıca `email` bulunur. `PATCH /users/me` ile `name` ve `bio` düzenlenebilir.
- PostgreSQL bağlantısı ayarlı backend’de profil verisi yeniden başlatma sonrası korunur. Profil isteği 503 dönerse geçici bağlantı hatası durumunu göster. Uzak PostgreSQL bağlantısında `/users/me` için yerel demo kimliği oluşturulmaz.
- Kendi profilini okumak veya düzenlemek ve ilan yazma işlemlerini denemek için [yerel demo modunu](../README.md#local-profile-demo) aç. Bu mod sabit demo profilini kullanır. Tarayıcı farklı bir origin kullanıyorsa CORS ayarını backend ekibiyle netleştir.
- Arama ekranı için `GET /search` çağrısına isteğe bağlı `q` (en fazla 100 karakter) ve `type` (`offered` veya `wanted`) gönder. Tüm türler seçiliyse `type` parametresini gönderme. Sonuçlar ilan dizisi olarak gelir. Beceri adını göstermek için `skill_id` değerini `GET /skills` yanıtıyla eşleştir. `200` ve boş dizi, sonuç bulunmadığı anlamına gelir. [Arama sözleşmesi](../docs/api-design.md#manual-search-mock-contract)
- Takas ekranı `status`, `sender_confirmed` ve `receiver_confirmed` alanlarını kullanır. Yorumlar iki kullanıcı da değerlendirme gönderince herkese görünür. Eşleşmeler karşılıklı beceri ilanlarından hesaplanır. İki kullanıcıyla denemek için [yerel demo](../README.md#local-profile-demo) adımlarını izle. [API sözleşmesi](../docs/api-design.md#exchanges-reviews-and-matching)

> MIS 411 projesinde Nesibe olarak frontend ve API entegrasyonu üzerinde çalışıyorum. Önce `frontend/README.md`, `docs/api-design.md` ve mevcut Git dalını incele. Profile API `feature/profile`, Services API `feature/services` ve manuel arama `feature/search` dalında geliştirildi. Çalıştırdığım backend’in `/openapi.json` çıktısından ilgili endpoint’lerin erişilebilirliğini doğrula. Erişilebilir API’lerle entegrasyon görevimde ilerle. Henüz erişilemeyen endpoint’ler için API taslağıyla uyumlu mock veri kullan. Beklenen yüklenme, boş liste ve hata durumlarını arayüzde ele al. Framework seçimi, CORS ve kimlik doğrulama için ekipte alınmış kararları kontrol et ve açık entegrasyon noktalarını belirt.
