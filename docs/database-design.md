# PostgreSQL tasarımı

## İlk migration

[001_core.sql](../backend/db/migrations/001_core.sql), beş çekirdek tabloyu oluşturur. PK’ler PostgreSQL tarafından üretilen `BIGINT` kimliklerdir. FK’ler de `BIGINT` kullanır.

| Tablo | Primary Key | Foreign Key |
|---|---|---|
| `users` | `id` | |
| `categories` | `id` | |
| `cities` | `id` | |
| `skills` | `id` | `category_id → categories.id` |
| `user_services` | `id` | `user_id → users.id`, `skill_id → skills.id`, `city_id → cities.id` |

- PostgreSQL, benzersiz e-postayı ve `offered` / `wanted` değerlerini kontrol eder. Uygulama e-postayı kaydetmeden önce normalize eder.
- Mevcut ilan isteğinde sunum biçimi bulunmadığı için varsayılan değer `online`. `in_person` ve `hybrid` ilanlar geçerli bir şehir gerektirir.
- Referans verilen kullanıcı, beceri, kategori ve şehir kayıtlarının silinmesi engellenir. Veri katmanı entegre edildiğinde ilan silme işlemi `archived_at` alanını dolduracak. Listeleme ve arama arşivlenmiş ilanları dışarıda bırakacak.
- `user_services (user_id, id)` benzersizlik kuralı, ileride takas ilanlarının sahipliğini birleşik FK ile doğrulamaya izin verir. Kullanıcıya göre ilan listeleme de bu indeksten yararlanabilir.
- `created_at` ve `updated_at` oluşturulurken otomatik doldurulur. Güncelleme sırasında `updated_at` değerini veri katmanı yazacak.

## Yerel kurulum

PostgreSQL çalışırken kendi yerel geliştirme veritabanını oluştur ve bağlantı bilgilerini ayarla. Örnek bağlantı biçimi [backend/.env.example](../backend/.env.example) dosyasında. PowerShell’de `$env:DATABASE_URL` değerini kendi bağlantı adresine ayarladıktan sonra depo kökünden çalıştır.

```powershell
psql --dbname "$env:DATABASE_URL" --set ON_ERROR_STOP=1 --single-transaction --file backend/db/migrations/001_core.sql
if ($LASTEXITCODE -ne 0) { throw '001_core.sql başarısız' }
psql --dbname "$env:DATABASE_URL" --set ON_ERROR_STOP=1 --single-transaction --file backend/db/migrations/002_exchanges.sql
if ($LASTEXITCODE -ne 0) { throw '002_exchanges.sql başarısız' }
psql --dbname "$env:DATABASE_URL" --set ON_ERROR_STOP=1 --single-transaction --file backend/db/migrations/003_remaining_modules.sql
if ($LASTEXITCODE -ne 0) { throw '003_remaining_modules.sql başarısız' }
```

Bu sıra boş bir veritabanı içindir. Her migration bir kez uygulanır ve kendi transaction'ında çalışır. Üçüncü dosya için sunucuda pgvector paketi ve bağlantı rolünde eklenti oluşturma yetkisi gerekir. Ortak Supabase geliştirme ortamında üç dosya da uygulanmıştır. Ardından yerel demo için üç katalog becerisini ve kategorilerini isteğe bağlı olarak yükle.

```powershell
psql --dbname "$env:DATABASE_URL" --set ON_ERROR_STOP=1 --single-transaction --file backend/db/demo_seed.sql
```

Seed tekrar çalıştırılabilir. Backend başlatılırken `DATABASE_URL` ayarlıysa `GET /skills`, `public.skills` tablosundaki aktif becerileri ID sırasıyla okur. Profil işlemleri `public.users` tablosunu kullanır. Profil güncellenirken veri katmanı `updated_at` değerini yazar. İlanlar bellekte tutulur.

## Takas ve değerlendirme

[002_exchanges.sql](../backend/db/migrations/002_exchanges.sql) ilk migration sonrasında uygulanır. Öneri, karar, onay ve yorum kayıtları eklendikten sonra korunur. Bu sürümde iptali yalnızca gönderen, bekleyen teklif üzerinde yapabilir. Kabul sonrasında iptal ve ilan metninin sürümlenmesi ekip kararına açıktır.

| Kayıt | Kullanımı |
|---|---|
| `exchanges` | İki taraf, onlara ait iki aktif sunulan ilan ve anlaşma koşulları. |
| `exchange_status_history` | Bekleyen teklif için tek karar. Alıcı kabul veya ret, gönderen iptal kaydı ekler. |
| `exchange_confirmations` | Kabulden sonra katılımcı başına bir tamamlanma onayı. |
| `reviews` | Tamamlanan takasta taraf başına bir değerlendirme ve 1–5 puan. |
| `exchange_states` | Teklifin karar ve onaylardan hesaplanan güncel durumu. |
| `published_reviews` | İki taraf da gönderdiğinde görüntülenecek yorumlar ve değerlendirilen kullanıcı. |

SQL Editor'da [senaryo dosyasının](../backend/db/tests/exchange_cases.sql) tamamını çalıştır. Dosya kendi geçici test kullanıcılarını ve ilanlarını ekler. Kontroller başarılı olduğunda işlem boş sonuçla biter ve test verileri geri alınır. Uygulama entegrasyonunda işlem yapan kullanıcıyı backend belirler. Kullanıcıya gösterilen yorumlar `published_reviews` üzerinden okunur.
