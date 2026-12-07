# Frontend

Owner: Nesibe. Framework and tooling TBD.

Planned screens: demo user, profile, offered/wanted services, search, reciprocal matches, exchange proposals and status, reviews.
Use the [API contract](../docs/api-design.md) for screens backed by mock data. The Profile and Services APIs can be tried in [local Swagger](http://127.0.0.1:8000/docs) when their backend code is present on the running branch. Agree API base URL, CORS origins and authentication with the backend team.

## Nesibe — Frontend ve API entegrasyonu

- Hizmet formundaki beceri seçeneklerini `GET /skills` yanıtından al. İlan oluştururken `skill_id`, `type` (`offered` veya `wanted`) ve `description` gönder. İlanın `user_id` alanını sunucu belirler.
- Genel kullanıcı profili `id`, `name` ve `bio` döndürür. Kendi profil yanıtında ayrıca `email` bulunur. `PATCH /users/me` ile `name` ve `bio` düzenlenebilir.
- Kendi profilini okumak veya düzenlemek ve ilan yazma işlemlerini denemek için [yerel demo modunu](../README.md#local-profile-demo) aç. Bu mod sabit demo profilini kullanır. Tarayıcı farklı bir origin kullanıyorsa CORS ayarını backend ekibiyle netleştir.

> MIS 411 projesinde Nesibe olarak frontend ve API entegrasyonu üzerinde çalışıyorum. Önce `frontend/README.md`, `docs/api-design.md` ve mevcut Git dalını incele. Profile API `feature/profile` dalında başladı. Services API `feature/services` dalında geliştiriliyor. Çalıştırdığım backend’in `/openapi.json` çıktısından ilgili endpoint’lerin erişilebilirliğini doğrula. Erişilebilir API’lerle entegrasyon görevimde ilerle. Henüz erişilemeyen endpoint’ler için API taslağıyla uyumlu mock veri kullan. Beklenen yüklenme, boş liste ve hata durumlarını arayüzde ele al. Framework seçimi, CORS ve kimlik doğrulama için ekipte alınmış kararları kontrol et ve açık entegrasyon noktalarını belirt.
