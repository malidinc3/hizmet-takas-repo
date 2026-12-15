# Hizmet Takas — MIS 411

AI-assisted peer-to-peer service exchange platform.

## MVP
Users list offered and wanted services, search manually, receive reciprocal matching suggestions, propose a bilateral exchange, confirm completion and review each other. No money, coins or multi-party exchange.

## Ekip

| Ekip üyesi | Sorumluluk |
|---|---|
| Ali | Backend ve servisler. Profil, ilan ve arama API’leri. |
| Nesibe | Frontend ve API entegrasyonu. |
| Halil | Backend veritabanı ve veri. PostgreSQL, veri modeli, migration ve demo verileri. |

Eşleştirme, ortak API sözleşmesi ve entegrasyon testleri ekipçe değerlendirilir.

## Veritabanı dalında neler teslim edildi?

`feature/postgres-schema` dalında Halil, ortak Supabase projesinin şemasını ve beceri kataloğu bağlantısını hazırladı. Supabase Table Editor’da `public` altında 23 uygulama tablosu, `research` altında 10 araştırma tablosu görülebilir. Örneğin takasta her ilan sahibine bir Foreign Key ile bağlanır. İki taraf da tamamlanmayı onaylayınca `exchange_states` görünümü takası tamamlanmış gösterir. İki taraf da puan verdiğinde yorumlar `published_reviews` görünümünde birlikte yayımlanır.

**Ali** bağlantıyı Swagger’da `GET /skills` ile deneyebilir. **Nesibe** ilan formundaki seçenekleri aynı yanıtın `id` ve `name` alanlarından alabilir. Profil kalıcılığı yerel PostgreSQL’de doğrulandı. İlan deposu PostgreSQL’e bağlandığında, API’den oluşturulan bir profil ve ilanın ortak Supabase’te aynı ID’lerle göründüğünü ve yeniden başlatma sonrası aramada bulunduğunu kontrol edin.

### Commit geçmişi nasıl okunur?

Commit, birlikte incelenebilecek dosya değişikliklerini Git geçmişine kaydeder. Aşağıdaki kısa kodlarla GitHub’da ilgili değişikliği açabilir veya terminalde örneğin `git show --stat d746f9d` ile hangi dosyaların değiştiğini görebilirsiniz. Dalı GitHub’a göndermek kodu ekiple paylaşır. SQL dosyalarının veritabanına uygulanması ayrı bir işlemdir. Ortak geliştirme veritabanına üç migration da uygulandı.

| Commit | Yapılan iş |
|---|---|
| `d746f9d` | Üç migration, beceri kataloğu için örnek veriler, takas kurallarını sınayan SQL dosyası ve temiz kurulum adımları eklendi. |
| `5882a20` | FastAPI’nin aktif becerileri PostgreSQL’den okuması sağlandı. Python bağlantı kontrolü, bağımlılıklar ve API sözleşmesi güncellendi. |
| `35819de` | Ekipteki görev dağılımı, veritabanı değişikliklerinin Ali ve Nesibe’ye etkisi ve Halil’le çalışma kuralları belgelendi. |

Üç migration boş bir test veritabanında sırayla çalıştırıldı. Takas senaryosu kendi test verilerini oluşturup işlem sonunda geri aldı. Backend testlerinin 58’i de geçti.

## Ekip entegrasyon notları

ChatGPT veya Codex ile çalışırken depoyu açın ve ilgili rolün başlangıç metnini kullanın. Asistan, mevcut dalı, ilgili dosyaları ve API taslağını kontrol ederek işe başlamalı.

- **Halil** — [Veritabanı ve veri bağlamı](#halil--veritabanı-ve-veri)
- **Nesibe** — [Frontend ve API entegrasyonu bağlamı](frontend/README.md#nesibe--frontend-ve-api-entegrasyonu)

### Değişikliklerin ekip üzerindeki etkisi

Veritabanı ve servis değişikliklerinin ekibe etkisini bu bölümde kaydedin. Etkilenen sözleşmeyi veya akışı ve varsa ekip üyesinin yapması gereken işi belirtin.

| Değişiklik | Ali’ye etkisi | Nesibe’ye etkisi |
|---|---|---|
| Görev dağılımı ve [Mahmut’un çalışma talimatları](AGENTS.md) belgelendi. | Servisler ile veri katmanı arasındaki değişiklikler bu bölümden takip edilebilir. Bu değişiklik için servis kodunda işlem gerekmiyor. | API ve demo verisini etkileyen değişiklikler bu bölümden takip edilebilir. Bu değişiklik için frontend entegrasyonunda işlem gerekmiyor. |
| [İlk PostgreSQL migration’ı](backend/db/migrations/001_core.sql) ve [isteğe bağlı demo kataloğu](backend/db/demo_seed.sql) eklendi. | PostgreSQL entegrasyonunda ilan listeleme ve arama `archived_at IS NULL` koşulunu kullanacak. Mevcut ilan isteğiyle uyum için veritabanı `delivery_mode` alanına varsayılan `online` değerini verir. | Beceri seçiminde `GET /skills` yanıtındaki ID kullanılır. |
| Python ile PostgreSQL bağlantı kontrolü eklendi. | Backend bağımlılıklarını yükledikten sonra depo kökünden `backend\.venv\Scripts\python.exe backend/db/check_connection.py` komutu ile `public.skills` okunabilir. Bağlantı adresi yerelde `backend/.env` içindeki `DATABASE_URL` alanına girilir. | Bu kontrol terminalden çalışır. Swagger ve frontend mevcut API’yi kullanır. |
| Beceri kataloğu PostgreSQL'e bağlandı. | Uvicorn başlatılırken `DATABASE_URL` ayarlıysa ilan doğrulaması ve beceri adıyla arama aynı veritabanı kataloğunu kullanır. Bağlantı hatasında katalog gerektiren işlemler 503 döner. | `GET /skills` aktif becerileri mevcut `id`, `name` biçiminde getirir. |
| Ortak Supabase geliştirme veritabanına üç demo profil ve her biri için bir sunulan hizmet eklendi. | Profil ve ilan ilişkileri Table Editor üzerinden incelenebilir. İlan API’si bellek içi depoyu kullanır. | Beceri seçiminde SAP Uzmanı, Satış Temsilcisi ve Tarih Öğretmeni seçenekleri de görünür. |
| Takas, onay ve değerlendirme tabloları ile [SQL senaryoları](backend/db/tests/exchange_cases.sql) eklendi. | Entegrasyonda güncel durum `exchange_states`, yayımlanmış yorumlar `published_reviews` üzerinden okunabilir. | Takas ekranları için API entegrasyonu bekleniyor. SQL senaryoları ortak geliştirme veritabanında denenebilir. |
| [Kalan 24 tablo](backend/db/migrations/003_remaining_modules.sql) ve pgvector ortak geliştirme veritabanına eklendi. | Kimlik, eşleştirme, iletişim ve yönetim tabloları servis entegrasyonuna hazır. Araştırma kayıtları ayrı `research` şemasında. | Table Editor'da `public` ve `research` şemaları incelenebilir. İlgili ekranların veri alışverişi için API sözleşmeleri ayrıca hazırlanacak. |
| Profil servisi `public.users` tablosuna bağlandı. | Halil ile bağlantı rolünün `public.users` üzerinde okuma, ekleme ve güncelleme yetkilerini kontrol edin. İlk migration kullanılıyor. Profil kalıcılığı yerel PostgreSQL’de test edildi. | Profil alanları aynı. `DATABASE_URL` ayarlıysa profil sunucu yeniden başlatıldığında korunur. Profil deposuna erişilemezse API 503 döner. Ortak Supabase bağlantısında yerel demo kimliği devre dışıdır. |
| İlan ve arama servisleri `public.user_services` tablosuna bağlandı. | Halil ile bağlantı rolünün ilan okumaya, eklemeye ve güncellemeye yetkili olduğunu doğrulayın. Silme işlemi `archived_at` alanını yazar. | İlan alanları ve arama parametreleri aynı. PostgreSQL’de ilanlar yeniden başlatma sonrası korunur. Arşivlenen ilanlar listelerden ve aramadan çıkar. |
| Takas, değerlendirme ve karşılıklı eşleşme API’leri eklendi. | Halil’in 002 migration’ındaki durum ve yayımlanan yorum görünümleri kullanılıyor. Supabase bağlantı rolünün bu nesnelere erişimi ekip ortamında ayrıca doğrulanmalı. | İki taraf tamamlanmayı onaylayınca takas biter. Değerlendirmeler iki taraf da yazınca görünür. Eşleşme şu aşamada karşılıklı beceri kuralını kullanır. |
| PostgreSQL bağlantıları ve arama iyileştirildi. | Backend süreci başına paylaşılan havuz 2–8 bağlantı kullanır. Ek migration gerekmez. Sanal ortam bağımlılıklarını requirements dosyasından güncelleyin. | Aramada isteğe bağlı `limit` ve `offset` ile sonuçları sayfalayabilirsiniz. Yanıt alanları ve Türkçe eşleşme davranışı korunur. |

### Halil — Veritabanı ve veri

**Performans entegrasyonu.** Ortak Supabase ortamında FastAPI’nin kullandığı bağlantı rolüyle bağlantı havuzunu doğrula. Her backend süreci 2 bağlantıyla başlar ve 8’e kadar çıkar. Toplam bağlantı bütçesinde backend süreçlerinin sayısını ve diğer istemcileri hesaba kat. Sanal ortamı güncel `backend/requirements.txt` ile güncelle. Ek migration gerekmez. Yetkili geliştirme ortamında eşzamanlı `GET /skills` ve `GET /search?limit=25` çağrılarını deneyip başarılı yanıtları, p95 süresini ve varsa bağlantı bekleme hatalarını kaydet. Yerel ölçümleri referans al, ortak ortamı kendi ölçümleriyle değerlendir.

Ortak Supabase geliştirme veritabanında 23 uygulama tablosu, 10 araştırma tablosu ve iki görünüm var. Üç migration bu ortamda uygulanmış durumda. Boş bir geliştirme veritabanı kurarken migration’ları numara sırasıyla ve her dosyayı ayrı bir transaction içinde çalıştırın. [Veritabanı tasarımı ve kurulum](docs/database-design.md)

Backend’in PostgreSQL depolarını kullanması için bağlantı adresini `backend/.env` içindeki `DATABASE_URL` alanına girin ve Uvicorn’u yeniden başlatın. Swagger’dan `GET /skills`, `POST /users` ve `GET /search` ile doğrulayabilirsiniz. Yazma senaryoları için ayrı bir geliştirme veritabanı kullanın. [API sözleşmesi](docs/api-design.md)

Manuel arama da ilan deposunu kullanıyor. PostgreSQL’e geçişte beceri adı ve ilan açıklaması eşleşmesi ile tür filtresi için mevcut API davranışını referans al. [Arama sözleşmesi](docs/api-design.md#manual-search-mock-contract)

Halil’le çalışırken önce [Mahmut’un çalışma talimatlarını](AGENTS.md), veritabanı taslağını ve API sözleşmesini oku. Şema kararlarında ID tipini, profil–beceri–ilan ilişkilerini ve takas geçmişinin korunmasını Ali’yle netleştir. API alanlarını ve demo verilerini etkileyen kararların Nesibe’ye etkisini yukarıdaki tabloya işle.

## Structure
- backend/ — FastAPI application
- frontend/ — frontend workspace (framework TBD)
- docs/ — API contract and design notes

## Local backend (Python 3.11+ suggested)
From the repository root:
```sh
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```
Health: http://127.0.0.1:8000/health
Swagger: http://127.0.0.1:8000/docs
Run tests from backend/: `python -m pytest`.

Set `DATABASE_URL` in `backend/.env` and restart Uvicorn to store profiles and listings in PostgreSQL and read its skill catalog. Without a database URL, all three use in-memory data. To run PostgreSQL integration tests, apply migration 001 and `backend/db/demo_seed.sql` to a disposable local database, set `POSTGRES_PROFILE_TEST_URL` to its connection address, then run pytest. Never commit real secrets.

### Local profile demo

Run from `backend/` in PowerShell with the virtual environment active:

```powershell
$env:PROFILE_DEMO_MODE = "local"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --no-proxy-headers
```

Open Swagger and try `GET /users/me` or `PATCH /users/me`. Both use the fixed demo profile. With a loopback PostgreSQL connection, the first demo request loads or creates `demo@example.test`. The demo identity is disabled when a remote database is configured. Use `GET /users/{id}` with the ID returned by `POST /users` to view another profile.

For a service listing, get a skill ID from `GET /skills`, then send it with `type` and `description` to `POST /services`. The listing belongs to the demo profile and appears in `GET /users/{id}/services`. Use the listing's ID with `PATCH /services/{id}` or `DELETE /services/{id}`.

Try `GET /search` in Swagger with a keyword from a skill name or listing description and an optional `offered` or `wanted` filter. The search uses the listings created in the running server.

To test a two-user exchange, use a disposable loopback PostgreSQL database with migrations 001–002 and the demo catalog. In addition to `PROFILE_DEMO_MODE=local`, set `PROFILE_DEMO_ACTORS=local` and run Uvicorn on loopback with proxy headers disabled. Create two profiles and pass the acting profile’s ID in the Swagger field `X-Local-Demo-User` on private requests. The header is honored only in this explicit local mode. For automated tests, point `POSTGRES_EXCHANGE_TEST_URL` to the disposable database.

Use this mode on loopback without a reverse proxy. To disable it, stop the server, remove the variable with `Remove-Item Env:PROFILE_DEMO_MODE`, and restart. The `/users/me` endpoints and service writes then return 401. Restarting resets in-memory data. PostgreSQL profiles and listings survive restarts.

## Workflow
main = stable; develop = integration. Create feature branches from develop and open PRs back to develop. Review shared schema changes together. Merge tested releases into main.
See [API draft](docs/api-design.md) and [database decisions](docs/database-design.md).
