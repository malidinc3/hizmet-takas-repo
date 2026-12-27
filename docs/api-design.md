# API design v0.1 — proposed contract

## Hesap ayarları

015 sonrasında kullanılabilir. Kullanıcı kimliği istek gövdesinden alınmaz. Ayarlar mevcut oturuma aittir. Şifre, e-posta ve kapatma işlemleri için doğrulanmış, şifreli hesap ve geçerli Bearer oturumu gerekir. Yerel demo başlığı bu işlemlere yetmez.

| İstek | Gövde ve sonuç |
|---|---|
| `GET /users/me/settings` | 200 ile `email_verified`, `has_password`, `show_location`, `notifications` döner. |
| `PATCH /users/me/settings` | `show_location` ve/veya `notifications` gönderilir. İkinci alan `message`, `exchange_pending`, `exchange_status`, `review_received` boolean alanlarının tamamını içerir. 200 ile güncel ayarlar döner. |
| `POST /users/me/password` | `current_password`, `password`. Yeni şifre kayıt kurallarını sağlamalı ve eskisinden farklı olmalı. Başarılı yanıt 204. |
| `POST /users/me/email/request` | `current_password`, `email`. Eski ve yeni adrese ayrı kodlar gönderilir. 202 ile `challenge_id` döner. |
| `POST /users/me/email/confirm` | Aynı oturumda `challenge_id`, `previous_code` ve `code` (yeni adres) gönderilir. 10 dakika, 5 deneme. Başarılı yanıt 204. |
| `POST /users/me/close` | `current_password` ve `confirmed: true` gerekir. Bekleyen veya kabul edilmiş açık takas varsa 409 ve işlem geri alınır. Başarılı yanıt 204. |

Şifre değişikliği, e-posta onayı ve kapatma tüm oturumları geçersiz kılar. 400 geçersiz kod, 401 geçersiz oturum, 403 yeniden kimlik doğrulama hatası, 409 adres çakışması veya açık takas, 422 geçersiz alan, 429 istek sınırı, 503 hizmet kesintisi anlamına gelir.

Konum kapatıldığında herkese açık profil ayrıntılarında şehir ve ilçe boş döner. İlçe filtresi bu profili eşleştirmez. İlan şehri ve hesap sahibinin konum bilgisi korunur. Bildirim tercihleri listeyi ve zil sayacını filtreler. Mesaj sayacı ve geçmiş kayıtlar korunur. `GET /notifications?activity=true` yalnızca son olayın kimliğini liste biçiminde döndürür ve ekran yenilemede kullanılır.

## Profil ayrıntıları, katalog ve ilan yönetimi

`POST /services` mevcut `skill_id` biçimine ek olarak `title` ve `category_id` ya da `title` ve `new_category` kabul eder. `PATCH` aynı alanlarla başlığı ve kategoriyi günceller. Onayı bekleyen ilanın kategorisi değiştirilemez. Yeni kategori önerileri genel katalogda, aramada ve eşleşmede görünmez. İlan sahibi `/users/me/services` yanıtında `category_status` alanını görebilir.

Admin, `PATCH /moderation/categories/{id}` ile onaylarken `status: "approved"` ve düzenlenmiş `name` alanını gönderir. Ret için yalnızca `status: "rejected"` gerekir. Serbest ilan başlıkları `GET /skills` kataloğundan çıkarılır, onaylı kategorideki ilanlar aramada kalır.

`admin` rolü `GET /moderation/categories` ile bekleyen önerileri, `PATCH /moderation/categories/{id}` ve `{"status":"approved"}` ya da `{"status":"rejected"}` ile karar verir. Karar ve karar veren kullanıcı saklanır. Onaylı kategori `/categories` yanıtına katılır. Bu akış 011 migration’ını gerektirir.

Eski profil ve temel ilan yanıtları aynı biçimi kullanır. Yeni alanlar değerleri varsa döner.

| Yol | Davranış |
|---|---|
| `GET /categories`, `GET /cities`, `GET /cities/{id}/districts` | Aktif katalog kayıtları |
| `GET /skills?category_id=…&include_category=true` | İsteğe bağlı kategori filtresi ve `category_id` |
| `GET /users/me/details`, `GET /users/{id}/details` | `city_id`, `district_id`, `avatar_url` |
| `PATCH /users/me/location` | `city_id` ve isteğe bağlı `district_id`. `city_id: null` konumu kaldırır. İlçe seçilen ile ait olmalı. |
| `PUT` veya `DELETE /users/me/avatar` | Fotoğrafı ekle/değiştir veya kaldır. PUT gövdesinde ham JPEG, PNG veya WebP, en fazla 3 MB. |
| `GET /users/{id}/avatar` | Profilde gösterilecek görsel. Supabase nesne anahtarı istemciye gönderilmez. |
| `GET /users/me/services` | Aktif ve pasif kendi ilanları |
| `PATCH /services/{id}/availability` | `{"active": false}` pasife alır, `true` tekrar etkinleştirir. Pasif ilanlar genel liste, arama ve eşleşmede gizlenir. Silinen ilanlar geri açılmaz. |

`POST /services` ve `PATCH /services/{id}` isteğe bağlı `delivery_mode` (`online`, `in_person`, `hybrid`), `city_id`, `experience_level` ve `need_priority` alır. Yüz yüze ve hibrit ilanlar için il gerekir. `need_priority` ve `experience_level: "any"` ihtiyaç ilanlarına özeldir. `paused: true` pasif ilanı belirtir.

`GET /search` mevcut `q` ve `type` parametrelerine ek olarak `category_id`, `city_id`, `district_id`, `skill_ids`, `delivery_mode`, `experience_level`, `min_rating`, `preferred_city_id`, `sort`, `limit` ve `offset` kabul eder. İlçe, ilan sahibinin aynı ile ait profil ilçesinden alınır. Birden fazla beceri için `skill_ids=1&skill_ids=2` biçimini kullan. `sort` değerleri `oldest`, `newest`, `name`, `rating`, `completed` ve `same_city` seçenekleridir. Puan hesabında yayımlanmış değerlendirmeler kullanılır. `limit` en fazla 100 olabilir. Parametreler verilmezse eski yanıt sırası ve dizi biçimi korunur.

`limit` verilmediğinde 100 kayıt alınır. `offset` en fazla 10.000 olabilir.

## Mesajlaşma, bildirim, güvenlik ve portföy

| Alan | Uç noktalar |
|---|---|
| Mesajlaşma | `POST /conversations` (`user_id`), `GET /conversations`, `GET` ve `POST /conversations/{id}/messages` (`body`) |
| Mesaj fotoğrafı | `POST /conversations/{id}/images` ham JPEG, PNG veya WebP kabul eder (en fazla 3 MB). `has_image` işaretli mesajın görseli `GET /conversations/{id}/messages/{message_id}/image` ile sadece konuşmanın taraflarına sunulur. Özel Storage bucket ve 017 migration gerekir. |
| Takas mesajı | `POST /exchanges/{id}/messages` yalnızca `body` alır. Sunucu alıcıyı takas taraflarından belirler ve mesajı aynı konuşmada `exchange_id` ile kaydeder. `GET /exchanges/{id}/details` taraflara teklifin güncel durumunu ve iki ilanı gösterir. Kabul ve ret mevcut uç noktaları kullanır. |
| Bildirimler | `GET /notifications`, `PATCH /notifications/{id}/read`. Mesaj bildirimleri ilgili konuşmayı `conversation_id` alanında gösterir. Mesaj, teklif ve takas durumu bildirimleri veritabanı işlemiyle birlikte kaydedilir. |
| Engelleme | `GET /blocks`, `PUT` ve `DELETE /blocks/{id}`. İki taraf arasında yeni mesaj, takas teklifi ve eşleşme engellenir. Geçmiş konuşmalar katılımcılara açık kalır. |
| Şikâyet | `POST /reports`. `target_user_id`, `target_service_id` veya `target_message_id` alanlarından biri, `reason_code` ve isteğe bağlı `details` alır. |
| Moderasyon | `GET /moderation/reports`, `PATCH /moderation/reports/{id}`. `moderator` veya `admin` rolü gerekir. Karar `resolved` veya `dismissed` olabilir. |
| Portföy | `GET /users/{id}/portfolio` (isteğe bağlı `service_id`), `GET /users/me/portfolio`, `POST /portfolio`, `PUT` ve `DELETE /portfolio/{id}`, `GET` ve `PUT /portfolio/{id}/image`. Kendi portföy listende pasif ilanların kayıtları da bulunur. Kayıt için `service_id`, `title`, isteğe bağlı `description` gerekir. İlan, kaydı oluşturan kişinin sunduğu bir hizmet olmalıdır. |
| Menü yetkileri | `GET /users/me/capabilities` kategori onayları, şikâyet yönetimi ve araştırma menülerinin görünürlüğü için `categories`, `moderation` ve `research` değerlerini döndürür. |

Konuşma, mesaj, bildirim ve moderasyon listeleri `limit` ve `before_id` ile en yeni kayıttan geriye sayfalanır. Portföy listelemesi `limit` ve `offset` kullanır. Yazma işlemlerinde kullanıcı oturumdan belirlenir.

## Araştırma kayıtları

Bütün `/research` uç noktaları `researcher` rolü ister. Halil çalışma, görev ve anket maddelerini `research` şemasında tanımlar. Katılımcı hesabı yerine çalışma içi bir kod kullanılır. Araştırmacı rızayı `consent_confirmed: true` ve `consent_version` ile kaydeder.

- `GET /research/studies`, `GET /research/studies/{id}/tasks`, `GET /research/survey-instruments` ve `GET /research/survey-instruments/{id}/items` tanımları okur.
- `POST /research/participants`, `POST /research/sessions` araştırma katılımcısı ve oturumunu oluşturur. `POST /research/participants/{id}/withdraw` rızanın geri çekilmesini, `POST /research/sessions/{id}/finish` oturum bitişini kaydeder.
- `POST /research/sessions/{id}/attempts` görev sonucu ve süreyi yazar. `POST /research/match-trials` bağımsız eşleşme denemesi ölçümünü kaydeder.
- `POST /research/sessions/{id}/surveys` bütün anket maddeleri için ölçeğe uygun birer cevap alır. `GET /research/studies/{id}/results` görev denemelerini, eşleşme denemelerini ve anket cevaplarını sayfalar. Rızasını geri çeken katılımcının oturumuna yeni veri eklenemez ve oturumu sonuçlarda gösterilmez.

## Şifreli kayıt, giriş ve e-posta doğrulaması

Nesibe’nin kayıt formu `POST /auth/password/register` adresine `name`, `email` ve `password` gönderir. API `202` ve `challenge_id` döndürür. Kullanıcı e-postadaki kodu `/auth/email-code/confirm` ile doğruladıktan sonra hesabıyla işlem yapabilir.

E-postaya bağlı şifreli bir hesap zaten varsa geçerli kayıt kodu doğrulandığında API `409` ve `{"detail":{"code":"email_already_registered"}}` döndürür. Kod tüketilir ve oturum açılmaz. Kayıt ekranı giriş ve şifre yenileme bağlantılarını gösterir.

- `POST /auth/password/login` şifre doğruysa `access_token` döndürür. Hatalı e-posta veya şifre `401` döndürür.
- `POST /auth/password/reset/request` bir `challenge_id` döndürür. Doğrulanmış hesaba yenileme kodu gönderilir.
- `POST /auth/password/reset/confirm` `challenge_id`, `code` ve yeni `password` alır. Başarılı işlem `204` döndürür ve önceki oturumları sonlandırır.

Şifre özetleri `user_credentials` tablosunda, kayıt doğrulanana kadar geçici özet `email_login_codes` tablosunda saklanır. Şifreli akış için 006 migration’ı gerekir.

## E-posta kodu sözleşmesi

`AUTH_EMAIL_CODE_MODE=smtp` etkin olduğunda kayıt ve giriş için aynı kod akışı kullanılır. Yeni kayıt isteği `name` ve `email`, giriş isteği `email` gönderir.

| İşlem | İstek | Yanıt |
|---|---|---|
| `GET /auth/email-code/status` | Gövde yok | `200` ve gönderici yapılandırması için `available` |
| `POST /auth/email-code/request` | `{ "name": "Ali", "email": "ali@example.com" }` | `202` ve `challenge_id` |
| `POST /auth/email-code/confirm` | `{ "challenge_id": "…", "code": "012345" }` | `200`, `access_token` ve `token_type` |
| `POST /auth/email-code/logout` | `Authorization: Bearer …` | `204` |

Özel uç noktalar `Authorization: Bearer …` başlığını kullanır. Kod gönderimi SMTP yapılandırmasına bağlıdır. Geçersiz veya süresi dolan kod `400`, geçersiz oturum `401`, gönderim sınırı `429`, gönderici ya da depolama erişim sorunu `503` döndürür. E-posta kodu modunda profil oluşturma kod onayıyla gerçekleşir.

### E-posta doğrulama

- `POST /auth/email-verification/request` isteği `{"email":"user@example.test"}` alır. Geçerli isteklerde kullanıcı kaydı, mevcut doğrulama durumu veya yeniden gönderim sınırından bağımsız olarak aynı `202` yanıtını verir. Uygun kullanıcı için arka planda e-posta hazırlanır. `202`, teslimat onayı değildir.
- Bağlantının `#token=...` bölümünü frontend okur. Kullanıcı doğrulamayı onayladığında frontend `POST /auth/email-verification/confirm` adresine `{"token":"..."}` gönderir. Başarı `204`, geçersiz, eski veya kullanılmış token `400` döner. Bağlantıyı açmak tek başına doğrulama yapmaz.
- Token 30 dakika geçerlidir. Hesap başına yeni bağlantı isteği en sık 60 saniyede bir işleme alınır. Yeni token, önceki tokenı geçersiz kılar. Backend yalnızca token özetini saklar. Doğrulama sonucu `public.users.email_verified_at` alanına yazılır.
- Özellik için migration 004, SMTP ve frontend adresi ayarları gerekir. Yapılandırma yoksa endpoint `503` döner. Bu akış giriş oturumu oluşturmaz.

20 business endpoints. With `DATABASE_URL` configured, profiles, listings, exchanges and reviews use PostgreSQL. REST, JSON. No coin/payment. The database uses BIGINT identities. Production authentication is pending. Private endpoints use the local demo identity during development.

| Module | Method | Path | Purpose |
|---|---|---|---|
| Profile | POST | /users | Create user |
| Profile | GET | /users/me | Own profile |
| Profile | GET | /users/{id} | Public profile |
| Profile | PATCH | /users/me | Edit profile |
| Services | GET | /skills | List skill catalog |
| Services | GET | /users/{id}/services | List offered/wanted services |
| Services | POST | /services | Add service |
| Services | PATCH | /services/{id} | Edit own service |
| Services | DELETE | /services/{id} | Remove own service |
| Search | GET | /search | Keyword search/filter |
| Matching | GET | /matches | Reciprocal suggestions |
| Exchange | POST | /exchanges | Propose exchange |
| Exchange | GET | /exchanges | List own exchanges |
| Exchange | GET | /exchanges/{id} | Exchange detail |
| Exchange | POST | /exchanges/{id}/accept | Receiver accepts |
| Exchange | POST | /exchanges/{id}/reject | Receiver rejects |
| Exchange | POST | /exchanges/{id}/cancel | Cancel pending offer (proposed sender only) |
| Exchange | POST | /exchanges/{id}/complete | Participant confirms completion |
| Reviews | POST | /exchanges/{id}/reviews | Review other participant |
| Reviews | GET | /users/{id}/reviews | Received reviews |

## Profile API

- `POST /users` accepts `{"name":"Ece Yilmaz","email":"ece@example.test","bio":"Illustration"}`. Only `name` and `email` are required. It returns 201 with the created profile and its generated integer `id`. Email is trimmed and lowercased. An existing email returns 409.
- `GET /users/me` returns 200 with `id`, `name`, `email`, and `bio` for the server-resolved user.
- `GET /users/{id}` accepts a positive integer and returns 200 with `id`, `name`, and `bio`. A missing profile returns 404.
- `PATCH /users/me` accepts `name` and/or `bio` and returns 200 with the updated profile. Omitted fields keep their values. Send `{"bio":null}` to clear the bio. Invalid payloads return 422, including attempts to set `id` or change `email`.
- Both `/users/me` endpoints return 401 without a server-resolved user. A fixed demo profile is available in [local demo mode](../README.md#local-profile-demo) with in-memory data or a loopback PostgreSQL database.
- Profile requests return 503 if the configured PostgreSQL profile store cannot be reached or queried. Without a database URL, profile records are held in memory.

## Services API (mock contract)

- `GET /skills` returns 200 with an array of catalog entries, each containing `id` and `name`. Use the IDs from this response when creating or editing a listing.
- The configured PostgreSQL catalog returns active skills ordered by ID. Requests that need a catalog lookup return 503 if the database query fails. With no database URL the local demo uses its built-in catalog.
- `GET /users/{id}/services` returns 200 with an array containing both offered and wanted listings. An existing user without listings returns `[]`. A missing user returns 404.
- `POST /services` accepts `{"skill_id":1,"type":"offered","description":"English lessons"}`. All three fields are required. `type` accepts `offered` or `wanted`. The description must contain 1–500 characters after trimming. It returns 201 with `id`, `user_id`, `skill_id`, `type`, and `description`. The server sets `user_id`.
- `PATCH /services/{id}` accepts any of `skill_id`, `type`, and `description` and returns 200 with the updated listing. Omitted fields keep their values. Explicit nulls and attempts to set `id` or `user_id` return 422.
- `DELETE /services/{id}` returns 204 with an empty body. PostgreSQL archives the listing and excludes it from reads and search. The in-memory repository removes the listing.
- Both read endpoints are public. Writes return 401 without a resolved user. Updates and deletes return 403 if the listing belongs to another user. A missing listing or a reference to a missing skill returns 404.

## Manual search (mock contract)

- `GET /search?q=web%20design&type=offered` is public. The optional `q` parameter accepts up to 100 characters. Search trims the query and matches a case-insensitive substring of the skill name or listing description. Turkish dotted and dotless I are treated as equivalent.
- Optional `type` accepts `offered` or `wanted`. When supplied, both the keyword and type must match. Omitting `q` or supplying a blank value skips keyword filtering. Omitting `type` includes both types. Invalid query parameters return 422.
- The 200 response is an array with the same listing fields as `GET /users/{id}/services`, ordered by ascending listing ID. No results returns `[]`. Search reads the current active listings, so updates and deletions are reflected immediately.

Oturumla yapılan `GET /search` çağrılarında kullanıcının kendi ilanları sayfalamadan önce çıkarılır. Misafir araması herkese açık ilanları gösterir. Kendine takas teklifi göndermek 409 döndürür.

## Exchanges, reviews and matching

Admin listesi uygun kartlara ek olarak her sayfada düşük puan ve koşul uyuşmazlığı gruplarından ayrı ayrı onda bir örnek gösterir. Aynı aday kümesi için örnek seçimi sabittir. Karar isteğindeki isteğe bağlı `seconds` alanı 0–86400 arası geçen süredir. Kontrol örneğinde olumlu karar kaçırılan uygun takası işaretler. Kullanıcı önerileri yalnız `ready` grubunda onaylanmış ve güncel içerikle eşleşen ilanlardan üretilir.

Hibrit puanlamada her ilan için önce kullanıcının yazdığı başlık, boşsa beceri adı alınır. Her yönde açıklama benzerliğinin ağırlığı üçte iki, başlık benzerliğinin ağırlığı üçte birdir. Farklı becerilerde her yön için aynı kategori, en az 0,70 başlık ve 0,75 açıklama benzerliği aranır.

Hibrit eşleşmede ihtiyaç ilanındaki `experience_level` her yönde asgari deneyimi belirtir. Sıralama `beginner < intermediate < advanced` şeklindedir. İhtiyaçta boş değer veya `any` kısıt koymaz. Belirli bir seviye istenirse düşük ya da eksik teklif seviyesi öneriyi engeller. Seviye puana eklenmez.

Apply migrations 001 and 002 and configure `DATABASE_URL`. These modules return 503 when their database store is unavailable. Use the [local two-user demo](../README.md#local-profile-demo) to exercise participant actions.

- `POST /exchanges` returns 201. The sender is the resolved user. Both listing IDs must reference active offered listings owned by the sender and receiver respectively. Optional nonblank `terms` defaults to `Mutual service exchange`. The exchange keeps both listing references.
- `GET /exchanges` lists the caller’s exchanges in descending ID order. `GET /exchanges/{id}` shows status and both completion flags to participants. An inaccessible exchange returns 403 and a missing exchange returns 404.
- Only the receiver can accept or reject. Only the sender can cancel. These decisions require a pending exchange. Either participant may confirm an accepted exchange. Repeating a participant’s confirmation returns the current state. Both confirmations are needed for completion. State and ownership conflicts return 409 for incompatible data or transitions, or 403 for unauthorized actors.
- A participant may submit one review per completed exchange. The backend derives the reviewee. `GET /users/{id}/reviews` publishes reviews once both sides submit, in descending review ID order.
- `GET /matches` returns up to 100 reciprocal pairs of offered listings for the caller. Both modes exclude blocked pairs in either direction and use discoverable, unpaused listings. Both users must have compatible active wanted listings. The default `MATCHING_MODE=exact` assigns 1.0. Optional `hybrid` evaluates the first 500 combinations with exact reciprocal skill IDs first, followed by listing IDs, with active accounts and skills. It checks delivery, city and text constraints, requires at least 50/100 in each direction and 60/100 harmonic mean, and selects one eligible combination per offered pair. Selection and ordering use only the priority set by the caller (high, normal or missing, low), then descending score. Priority does not modify eligibility or match_score. The API score is normalized to 0–1. Inference failure returns 503. Optional reviewed mode shows only approved snapshots. Hybrid and reviewed include a reason with directional scores. Admins list pending cards using GET /moderation/matches?offset=0 and POST status (approved or rejected) plus an optional reason to /moderation/matches/{key}?offset=0. Conflicting decisions return 409.

### Example payloads
Exchange create: `{"receiver_id":2,"offered_service_id":101,"requested_service_id":205,"message":"Interested?"}`. Both IDs reference offered services: sender's and receiver's respectively.
Exchange response: `{"id":1,"sender_id":1,"receiver_id":2,"offered_service_id":101,"requested_service_id":205,"status":"pending","sender_confirmed":false,"receiver_confirmed":false}`.
Review create: `{"rating":5,"comment":"Great experience"}`.
Match example: `{"matches":[{"user_id":2,"offered_service_id":205,"suggested_exchange_service_id":101,"match_score":0.95}]}` (score illustrative, method TBD).

## Rules to agree
- No self-exchange; validate ownership and service types.
- Only receiver accepts/rejects pending offer; only participants read exchange details.
- Accepted -> completed after both confirm; terminal states cannot transition. Completion should be idempotent. Cancellation after acceptance TBD.
- One review per participant per completed exchange; reviewee derived by server.
- Reciprocal skill matching is required in both modes. Semantic scoring is available through `MATCHING_MODE=hybrid`.
- Proposed HTTP statuses: 200 read/update/action, 201 creation, 204 deletion; 401 unauthenticated, 403 forbidden, 404 missing, 409 invalid state/duplicate, 422 invalid request. Agree pagination, error format, CORS and demo identity before integration.
- /health is separate infrastructure endpoint.
