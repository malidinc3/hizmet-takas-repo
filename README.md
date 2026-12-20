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
| Üyelikte “Adımı atla” kaldırıldı. Alt sıradaki “Daha sonra tamamla” ana sayfayı açar. | Mevcut profil kaydı kullanılır. API, şema, migration ve demo verisi değişmedi. | Tanıtım kaydedilir. Hizmet ve ihtiyaç ekleme ertelenebilir. Kurulum değişmedi. |
| Üyelikte “Hizmet ekle” kartlarında sıra numarası küçük, hizmet adı alt satırda gösterilir. | API, şema, migration ve demo verileri değişmedi. | Numaralar silme sonrası güncellenir. Kurulum değişmedi. |
| Üyelikte ikinci adımın başlığı “Hizmet ekle”, düğmesi “Yeni hizmet ekle” oldu. | API, şema, migration ve demo verileri değişmedi. | Profil kartlarındaki düğmeler ve kurulum değişmedi. |
| Profilim’de hizmet kartları portföy önizlemelerini ve çalışma sayısını gösterir. | API, şema, migration ve demo verileri değişmedi. | Hizmet detayı önceki genişliğinde açılır. Görsele tıklayınca tamamı büyütülür. Kurulum değişmedi. |
| Hizmet kartındaki “Portföy ekle” düğmesi “Hizmet ekle” ile aynı görünüme getirildi. | API, şema, migration ve demo verileri değişmedi. | Ortak düğme stili ve artı simgesi kullanılıyor. Kurulum değişmedi. |
| Portföy sekmesi kaldırıldı. Çalışmalar hizmet kartından eklenir ve ilgili hizmetin detayında gösterilir. | API, şema, migration ve demo verileri değişmedi. Portföy için sunucu desteği yok. | Çalışmalar yerel olarak `serviceId` ile bağlanır. Eski çalışmalar Hizmetler’den eşleştirilebilir. Kurulum değişmedi. |
| Profil paylaşımı sağ üstteki simgeye taşındı. Profilim’e “AI eşleşmelerimi gör” bağlantısı eklendi. | Mevcut karşılıklı beceri eşleştirmesi kullanılır. API, şema, migration ve demo verileri değişmedi. | Bağlantı yalnızca kendi profilinde görünür ve `#/eslesmeler` sayfasını açar. Kurulum değişmedi. |
| Keşfet arama kutusunda örnek hizmetler yazılıp silinir. | Animasyon API isteği göndermez. Şema, migration ve demo verileri değişmedi. | Kutu odaktayken, doluyken veya azaltılmış hareket açıkken animasyon durur. Kurulum değişmedi. |
| Giriş ekranındaki görsel panel açık mavi oldu. | API, şema, migration ve demo verileri değişmedi. | Üyelik ekranının rengi ve mobil düzen korundu. Kurulum değişmedi. |
| Keşfet ve ana sayfa videolarının boyutları eşitlendi. Keşfet’te kategori başlığı videoya yaklaştırıldı ve yazı rengi ana sayfayla eşleştirildi. | API, şema, migration ve demo verileri değişmedi. | İki sayfa ortak yükseklik kurallarını ve `--navy` metin rengini kullanır. Kurulum değişmedi. |
| Keşfet aramasında mor iç çerçeve kaldırıldı. | API, şema, migration ve demo verileri değişmedi. | Odak, arama kutusunun gölgesiyle belirtilir. Kurulum değişmedi. |
| Keşfet girişinde video ve başlığın altında arama alanı | API, şema, migration ve demo verileri değişmedi. | Ana sayfa ve Keşfet aynı video bileşenini ve renk filtresini kullanıyor. Yeni video `frontend/public/discover-hero.mp4` içinde. Kurulum değişmedi. |
| Ana sayfadaki video düğmesi kaldırıldı. | API, şema, migration ve demo verileri değişmedi. | Sessiz otomatik oynatma, döngü ve azaltılmış hareket tercihi korundu. Kurulum değişmedi. |
| Keşfet’teki “Hizmetler” başlığı kaldırıldı. | API, şema, migration ve demo verileri değişmedi. | Kategori başlıkları ve sonuç filtreleri korundu. Kurulum değişmedi. |
| Ana sayfadaki “Takas arkadaşlarını keşfet” bölümü kaldırıldı. | API, şema, migration ve demo verileri değişmedi. | Keşfet sonuçlarındaki profil kartları korundu. Kurulum değişmedi. |
| Ana sayfanın altındaki görselli üyelik çağrısı kaldırıldı. | API, şema, migration ve demo verileri değişmedi. | Üst bölümdeki üyelik bağlantıları korundu. Kurulum değişmedi. |
| Ana sayfa giriş videosunun kaplaması açık mavi oldu, bulanıklık 2 px’e indi. | API, şema, migration ve demo verileri değişmedi. | Masaüstü ve mobil görünüm mevcut `--soft-blue` rengini kullanıyor. Kurulum değişmedi. |
| Keşfet’e Güzellik, Evcil Hayvanlar, Sağlıklı Yaşam ve Diğer eklendi. Fotoğraf ve Video genişletildi. | API, şema, migration ve demo verileri değişmedi. Uzman doğrulaması uygulanmıyor. | Ortak hizmetler tek kayıtla birden fazla kategoride gösterilir. Alternatif adlar aynı hizmete bağlanır. Kurulum değişmedi. |
| Keşfet’ten Kişiler sekmesi kaldırıldı | API, şema, migration ve demo verisi değişmedi. | Eski `?people=1` bağlantısı hizmet kataloğunu açar. Yerel kurulum değişmedi. |
| Keşfet kategori dizini | `/skills` ve `/search` sözleşmeleri, şema, migration ve demo kayıtları değişmedi. | Kategoriler ve eski ad eşlemeleri `frontend/src/discoverCatalog.js` içinde. API modunda filtreler örnek verilere geçmez. Yerel kurulum değişmedi. |
| Ayrıntılı eşleşme kartları ve tercihler frontend demosuna eklendi. Şema, migration, backend demo verisi ve kurulum değişmedi. | Puan ölçeği, öneri gerekçesi, gizleme ve yenileme sözleşmesi netleştirilecek. | Örnek puanlar araştırma ölçümü olarak kullanılamaz. Servis bağlantısı `matchingService.js` üzerinden yapılacak. |
| Hizmet ve portföy yönetimi profile taşındı. Şema, migration, backend demo verisi ve kurulum değişmedi. | İlan durumu, tercihler ve görsel yükleme için API sözleşmesi netleştirilecek. | Eski yönetim adresleri ilgili profil sekmesine yönlenir. |
| Ana sayfada video üst menünün arkasından başlar. Başlık iki satıra, profil hatırlatması tanıtım şeridinin altına yerleştirildi. | API, veritabanı ve demo verileri değişmedi. | Video `frontend/public/hero.mp4` dosyasından oynatılır. Kurulum değişmedi. |
| React ve Vite ile yerel frontend demosu ve isteğe bağlı API deneme ekranı eklendi. Şema, migration ve backend demo verisi değişmedi. | Profil, ilan ve arama denemeleri için yerel demo kimliği ile CORS ayarını kontrol et. | `frontend` içinde `npm ci` ve `npm run dev` çalıştır. `baslat.cmd` ve `npm.cmd run dev` aynı adresi kullanır (`http://127.0.0.1:5173/`). API ayarı için frontend README dosyasına bak. |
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
| Nesibe’nin sayfaları FastAPI’ye bağlandı. | Yerel tarayıcı için `FRONTEND_ORIGINS` ayarını kullan. Demo yazma işlemleri için loopback üzerinden yerel PostgreSQL’i ve demo kimliğini etkinleştir. | Keşfet, profil, ilan, eşleşme, takas ve doğrulama kendi sayfalarında çalışır. Beceri seçimi `GET /skills` kullanır. [Frontend çalıştırma ve entegrasyon notları](frontend/README.md#backend-servislerini-tarayıcıdan-kullanma) |
| E-postaya gelen kodla kayıt ve giriş eklendi. | Halil, [005 migration’ını](backend/db/migrations/005_email_code_auth.sql) 003 ve 004 sonrasında uygular. Oturumlar mevcut `auth_sessions` tablosuna yazılır. SMTP ayarları ve kod anahtarı backend ortamında saklanır. | Nesibe, `VITE_EMAIL_CODE_AUTH=true` ile kayıt ve girişte e-posta kodu akışını açar. Oturum gerektiren istekler bearer token kullanır. [Kurulum ve test adımları](frontend/README.md#e-posta-koduyla-gerçek-kayıt) |
| Profil fotoğrafı ve il–ilçe alanları profil formunda kullanılabilir. | Profil API’si ad ve tanıtım alanlarını alır. Fotoğraf ve konum için veritabanı adımı gerekmez. | API bağlı modda fotoğraf ve konum, kullanıcının tarayıcısında hesap bazında saklanır ve kendi profilinde görünür. |
| Örnek şifre, gelişmiş filtreler ve sunucusu hazır olmayan arayüz akışları kullanılabilir. | Örnek oturum sunucuya istek göndermez. | Nesibe, **Örnek uygulamayı aç** seçeneğiyle eski demo akışını açabilir. Profildeki portföy ve ek ilan alanları tarayıcıda saklanır. |
| Orijinal şifreli kayıt, giriş ve yenileme formları bağlandı. | [006 migration’ını](backend/db/migrations/006_password_challenges.sql) uygula. Şifre özetleri mevcut `user_credentials` tablosunda tutulur ve mevcut SMTP kod akışı kullanılır. | İlk kayıtta e-posta doğrulanır. Giriş formu e-posta ve şifre alır. Ana sayfadaki sekiz kategori kartı ve ilan formundaki metin alanı korunur. |

### Halil — Veritabanı ve veri

**Backend servisleri 007–010.** Migration’ları numara sırasıyla uygula. 007 ilan ayrıntıları ve pasif durumunu, 008 ilçe ve profil ayrıntılarını, 009 engelleme ve bildirim tetikleyicilerini, 010 hizmete bağlı portföyü ekler. `demo_seed.sql` artık şehir ve ilçe örnekleri de ekler. Supabase Storage’da en fazla 3 MB JPEG, PNG ve WebP kabul eden private bir bucket oluştur. `SUPABASE_URL`, `SUPABASE_STORAGE_KEY` ve `SUPABASE_AVATAR_BUCKET` değerlerini FastAPI ortamında tanımla. Profil ve portföy görselleri FastAPI üzerinden sunulur. [Supabase bucket ayarları](https://supabase.com/docs/guides/storage/buckets/fundamentals)

Nesibe’nin `0f640ca` frontend dosyaları bu çalışmada aynen korunuyor. Frontend bağlantısı yapılırken yeni uç noktalar ve istek alanları için [API sözleşmesini](docs/api-design.md) kullan. Eski ekranlar çalışmaya devam eder. Yeni servisler arayüze bağlanana kadar Swagger üzerinden denenebilir.

Araştırma kayıtları 003 migration’ındaki `research` tablolarını kullanır. Halil çalışma, görev ve anket tanımlarını hazırlar ve erişecek ekip üyelerine `researcher` rolü atar. Katılımcı koduna e-posta veya ad yazılmaz. [Araştırma API’si](docs/api-design.md#araştırma-kayıtları)

**Nesibe için entegrasyon notu.** Üst menüde mesajlar ve bildirimler, Profil menüsünde engellenen kullanıcılar bulunur. Şikâyetler yetkili moderatörlere, araştırma kayıtları araştırmacılara gösterilir. Profilde il, ilçe ve fotoğraf, hizmet portföyü ve ilan durumu API üzerinden kaydedilir. Keşfet filtreleri ve sıralama PostgreSQL araması üzerinden çalışır. Yeni ekranları eşleştirirken `frontend/src/pages/CommunityTools.jsx` ve `frontend/src/pages/Research.jsx` dosyalarını kullan. Ortak ortamda 007–011 migration’ları, Storage ayarları ve rol atamaları Halil’in kontrolünden geçmelidir.

**Kategori önerileri (011).** İlan adı serbest yazılır. Mevcut kategoriyle ilan doğrudan yayımlanır. Yeni kategori ve ona bağlı ilanlar `pending` durumunda kalır. `admin` rolündeki ekip üyeleri Profil menüsünden **Kategori onayları** ekranına girer. Onay hem kategoriyi seçenek olarak ekler hem pasife alınmamış ilanları görünür yapar. Reddedilen kategoriler ve ilanlar genel ekranda görünmez. `admin` rolünü yalnızca yetkili hesaplara Halil atar.

**Frontend API entegrasyonu.** Nitelikli tarayıcı adreslerini `FRONTEND_ORIGINS` ayarında belirt. Yerel Vite adresi `http://127.0.0.1:5173`. Nesibe’nin [frontend kurulum notlarında](frontend/README.md#backend-servislerini-tarayıcıdan-kullanma) API adresi ve iki kullanıcılı yerel demo ayarları yer alır.

> MIS 411 projesinde Halil olarak frontend entegrasyonunu inceliyorum. Şifreli kayıt ve e-posta doğrulaması için 001–006 migration’larını ve beceri kataloğunu kullan. SMTP bilgileri backend ortamına girilir. Yerel testte iki profilin `offered` ve `wanted` ilanlarını karşılıklı oluştur ve takas durumunu iki taraftan doğrula. Konum ve katalog kategorisi gibi ek alanlar gerektiğinde API sözleşmesini Ali ve Nesibe ile birlikte belirle. Nesibe’nin yerel başlatma adımları [VS Code promptu](frontend/README.md#vs-code-için-tek-prompt) bölümünde.

**E-posta doğrulama entegrasyonu.** [004 migration’ını](backend/db/migrations/004_email_verification.sql) ortak geliştirme ortamında ekip onayıyla uygula. Backend bağlantı rolünün `public.email_verifications` ve `public.users.email_verified_at` alanına erişimini doğrula. Gönderici adresini ve TLS SMTP sağlayıcısını belirleyip `backend/.env.example` içindeki ayarları güvenli ortam yapılandırmasına taşı.

**Nesibe ve Halil için kayıt notu.** Mevcut şifreli hesap için kayıt isteği yine doğrulama kodu gönderir. Kod doğrulandıktan sonra `email_already_registered` yanıtı ekranda giriş ve şifre yenileme bağlantılarını gösterir. Bu değişiklik mevcut PostgreSQL benzersizlik kuralını kullanır.

**API girdi ve yük sınırları.** Sunucu metin uzunluklarını, izinli değerleri ve ID aralıklarını doğrular. Yazma gövdeleri 32 KiB, profil ve portföy görselleri 3 MB, istek adresi 8 KiB ile sınırlıdır. Gövdenin 15 saniye içinde tamamlanması gerekir. Bir IP dakikada 60 yazma isteği gönderebilir. Her FastAPI worker’ı en fazla 32 eşzamanlı API isteği alır. Sınır aşımında `413`, `414`, `429` veya geçici yoğunluk için `503` döner. `429` ve yoğunluk `503` yanıtlarında `Retry-After` bulunur.

**Halil ve Nesibe için dağıtım notu.** Arama bir istekte en fazla 100 kayıt döndürür ve `offset` en fazla 10.000 olabilir. PostgreSQL’de API işlemlerinde sorgu süresi 5 saniye, kilit bekleme süresi 2 saniyedir. Bu sürüm için SQL migration gerekmez. Birden fazla worker veya sunucu açıldığında IP sınırı her süreçte ayrı tutulur. Paylaşılan hız sınırını ters vekilde yapılandırın ve istemci IP bilgisini yalnız güvenilen vekilden kabul edin. [PostgreSQL sorgu sınırları](https://www.postgresql.org/docs/current/runtime-config-client.html#RUNTIME-CONFIG-CLIENT-STATEMENT)

Gönderici ayarları olmadan doğrulama akışını test etmek için geçici bir yerel PostgreSQL veritabanına migration 001 ve 004’ü uygula. `POSTGRES_EMAIL_TEST_URL` ile bu veritabanını gösterip `backend/` dizininde `python -m pytest tests/test_email_verification.py` çalıştır. Test e-posta teslimini taklit eder.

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
