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

## 21 Aralık 2026 · Günlük teslim özeti

| Alan | Tamamlanan çalışma ve ekip için anlamı |
|---|---|
| Bildirimler | Ali i?in `GET /notifications/counts` ve `PATCH /conversations/{id}/read?through_id=?` eklendi. Nesibe i?in mesaj ve bildirim saya?lar? ile de?erlendirme bildirimi ba?land?. ?ema ve demo verisi ayn?, iki uygulama birlikte g?ncellenmeli. |
| Yapay zekâ motoru | MiniLM, aynı kategoride farklı beceri adlarıyla açılan ilanları da değerlendiriyor. İlan başlığı ve açıklaması iki yönde puanlanıyor. Deneyim seviyesi asgari koşul olarak uygulanıyor. İhtiyaç önceliği, uygun adayların sırasını belirliyor. Tekrarlanan metinler için vektör önbelleği kullanılıyor. |
| Eşleşme ekranları | Nesibe’nin kullandığı `GET /matches` yanıtında uyum puanı ve iki yönün gerekçesi bulunuyor. Yerel backend `MATCHING_MODE=reviewed` ile çalışıyor. Adminin onayladığı dört ilan güncelliğini koruduğu sürece iki kullanıcı da aynı takası görebiliyor. |
| Admin kararları | Ali’nin ayrı bir veritabanı kurarken sırayla uygulayacağı 012 ve 013 migration’ları ortak Supabase’e uygulandı. Karar, inceleyen kişi, not, kart türü ve inceleme süresi saklanıyor. Düşük puan ve koşul uyuşmazlığı gruplarından alınan %10’luk kontrol örnekleri, motorun kaçırdığı uygun takasları ölçmek için kullanılıyor. |
| Giriş ve bağlantı | Admin ve standart kullanıcı rolleri hazırlandı. Yerel frontend adresleri backend’in CORS izin listesine eklendi. Tarayıcıdan arama isteği doğrulandı. Kayıt, e-posta doğrulama ve parola ile girişin uçtan uca testi, gönderici SMTP hesabının yapılandırılmasını bekliyor. |
| İl ve ilçe kataloğu | HGM 2026 listesine göre 81 il ve 973 ilçe ortak Supabase’e yüklendi. İzmir’in 30 ilçesi API üzerinden doğrulandı. Mevcut İzmir/Karşıyaka profil bağlantısı korundu. Ayrı kurulumlar için [konum SQL dosyası](backend/db/turkiye_locations.sql) kullanılabilir. |

Eşleşme değişiklikleri yerel `5e4458a` commit’inde kaydedildi. Son tam backend testinde 101 test geçti, 12 test atlandı. Frontend üretim derlemesi tamamlandı. Gerçek hesaplarla admin onayından takasın tamamlanmasına kadar olan kullanıcı testi ve hizmet kategorileriyle beceri kataloğunun düzenlenmesi sırada.

## Halil’in eşleşme ve veritabanı güncellemesi

Ortak Supabase veritabanında 004–011 numaralı migration’lar uygulandı. **Ortak veritabanında bu dosyaları tekrar çalıştırmayın.** Mevcut kayıtlar korundu ve yeni demo verisi eklenmedi. Ayrı bir veritabanı kuruyorsanız [şema notlarını](docs/database-design.md#ortak-supabase-şeması) izleyin.

- **Ali** — `GET /matches` varsayılan olarak karşılıklı beceri kimliklerini eşleştirir. [Hibrit modu](#hibrit-eşleşmeyi-etkinleştirme) açtığınızda MiniLM açıklamaları iki yönde puanlar. Türkçe kurallar miktar, süre ve hizmet koşullarındaki çelişkileri denetler. Engellenen hesaplar ve duraklatılan ilanlar önerilmez.
- **Nesibe** — Yanıt alanları aynı kaldı. `match_score` değeri 0–1 aralığında döner. Arayüz puanı 100 ile çarpar. Bu değer uyum puanıdır. Karşılıklı ihtiyaç ilanı yoksa boş liste beklenir.
- **Admin incelemesi** — [Yerel demo](backend/experiments/README.md#admin-inceleme-demosu) iki yönlü puanları ve olası çelişkileri tek kartta gösterir. Kararlar yalnızca tarayıcıda saklanır. Canlı Eşleşme onayları ekranı kararları Supabase üzerinde saklar. Onaylı öneriler için MATCHING_MODE=reviewed seçilir.

Deneylerdeki örnekler sentetiktir. [Test sonuçları ve sınırlamalar](backend/experiments/README.md#hibrit-eşleşme) gerçek kullanıcılar için başarı garantisi vermez.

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
| Profildeki istatistik kartlarının zemini beyaz oldu. | API, şema, migration, demo verisi ve kurulum değişmedi. | Kartlar ortak `paper` stilini kullanıyor. |
| Keşfet’te seçili kategori beyaz, diğer kategoriler ve hizmet bağlantıları açık mavi oldu. | API, şema, migration, demo verisi ve kurulum değişmedi. | Seçili kategori stili `discover.css` içinde `aria-pressed` ile uygulanıyor. |
| Ana işlem düğmeleri koyu maviye geçti. Mesaj, iptal, silme ve pasif durumların renkleri korundu. | API, şema, migration, demo verisi ve kurulum değişmedi. | Ana düğmeler `frontend/src/style.css` içindeki `--slate` rengini kullanıyor. |
| Site genelinde mint yeşilinin yerini açık mavi aldı. Giriş ve üyelik aynı zemini kullanıyor. | API, şema, migration, demo verisi ve kurulum değişmedi. | Mesajlar ve ilan etiketleri `--soft-blue` ve `--pale-blue` ile ayrılıyor. Site simgesi de güncellendi. |
| Üyelik ekranında “Hizmet Takası nedir?” başlığı altında kısa bir açıklama yer alıyor. | API, şema, migration, demo verisi ve kurulum değişmedi. | Giriş görseli `skill-network.png` 20 piksel aşağı alındı. Üyelik görseli `pexels-pnw-prod-7625042.jpg`. 900 piksel ve altında görseller gizlenir, açıklama formun üstünde kalır. |
| Ana sayfa, Keşfet, profil, eşleşmeler, ayarlar, bildirimler ve bilgi sayfalarında renkler ortak palete bağlandı. | API, şema, migration, demo verisi ve kurulum değişmedi. | Ortak yüzey ve hata renkleri `frontend/src/style.css` içinde tanımlı. İki tanıtım videosuna aynı renk katmanı uygulanıyor. |
| KVKK metninde oturum kayıtları, doğrulama denemeleri ve IP adresinin kullanımı açıklandı. | API, şema, migration, demo verisi ve kurulum değişmedi. Yayından önce sunucu günlüklerinin içeriği ve saklama süreleri doğrulanmalı. | İşlenen kişisel veriler bölümündeki taslak notu kaldırıldı. |
| Gizlilik Politikası ve KVKK başlığı tarayıcıda kullanılan depolama yöntemlerine göre güncellendi. | API, şema, migration, demo verisi ve kurulum değişmedi. | Çerez ve takip aracı ifadeleri ile metinde görünen boşluk kodu kaldırıldı. |
| Kullanım Koşulları’ndaki boş işletmeci satırı kaldırıldı. | API, şema, migration, demo verisi ve kurulum değişmedi. | İletişim adresi ve KVKK metni korundu. |
| Hakkımızda ve Nasıl Çalışır sayfalarının sonundaki üyelik ve keşif düğmeleri kaldırıldı. | API, şema, migration, demo ve kurulum değişmedi. | Bilgi sayfası testi güncellendi. Ana sayfa düğmeleri korundu. |
| Footer için yedi herkese açık bilgi sayfası eklendi. Giriş, üyelik ve gizlilik ayarları aynı KVKK metnine bağlandı. | API, şema, migration, demo ve kurulum değişmedi. Yayından önce işletmeci ve teknik kayıt bilgileri doğrulanmalı. | Gizlilik Politikası ve Kullanım Koşulları tarihleri `frontend/src/content/information.json` içinde 27.12.2026 olarak gösteriliyor. Formdaki bağlantılar yeni sekmede, footer aynı sekmede açılır. |
| Hesap ayarları, e-posta ve şifre değişikliği, konum ve bildirim tercihleri, hesap kapatma. | Önce [015 migration’ını](backend/db/migrations/015_account_settings.sql) uygula, ardından API ve frontend’i birlikte doğrula. Bildirim listesi, sayaç ve ilçe araması yeni şemayı kullanır. SMTP ve oturum yapılandırması korunur. | [API ayrıntıları](docs/api-design.md#hesap-ayarları). Gerçek hesaplarda tercihler sunucuda saklanır. API’siz demoda bildirim filtresi tarayıcıya özeldir. Demo verisi değişmedi. |
| Takas bildirimleri doğrudan Takaslarım listesini açar. Mesaj ve değerlendirmeler ilgili konuşmaya veya yoruma gider. | API, şema, migration ve kurulum değişmedi. | Demodaki ara ekran ve “Bildirimlere dön” bağlantısı kaldırıldı. |
| Bildirimler ekranına okunmamış filtresi ve demo oturumuna örnek bildirimler eklendi. | Mevcut API kullanılıyor. Şema, migration ve kurulum değişmedi. | Zilden listeye geçilir. Örneklerin okunma durumu sayfa yenilenince sıfırlanır. |
| Ana sayfa ve Keşfet videolarındaki oynat/duraklat düğmesi kaldırıldı. | API, şema, migration, demo verisi ve kurulum değişmedi. | Videolar sessiz döngüde oynar. Hareket azaltma açıkken otomatik başlamaz. |
| İki yön ve ortak puan için alt sınır 45. Uzmanlık farkı olan çiftler ortak puan en az 60 olduğunda ve başka engel yoksa admin incelemesine alınır. | Eşleşme servisi yeni eşikleri kullanır. Migration, demo verisi ve kurulum değişikliği gerekmez. | Mevcut onay ve kalite kontrol kartları kullanılır. |
| Eşleşme sırasında seçili yazım hataları ve eş anlamlı ifadeler düzenlenir. İlan metni ve karar anahtarı özgün içeriği kullanır. | Admin yanıtında `specialty_review` alanı bulunur. Ek migration, demo verisi veya kurulum gerekmez. | Ayrıntıları farklı fakat anlamca yakın adaylar için kalite kontrol kartı gösterilir. |
| Eşleşmede ortak başlık ve genel yardım ifadeleri ayıklandıktan sonra hizmet ayrıntıları karşılaştırılır. | Ayrıntılar örtüşmediğinde aday kalite kontrolüne alınır. API sözleşmesi, şema, demo verisi ve kurulum aynı kalır. | Admin ekranında mevcut koşul uyuşmazlığı kartı kullanılır. |
| Yeni kategori öneren ilanlarda ve onay bekleyen ilanların düzenlenmesinde açıklama en az 70 karakter olmalı. | API baştaki ve sondaki boşlukları saymaz. Şema ve demo verisi değişmedi. | İlan alanında karakter sayısı gösterilir. Kayıt ve ilan yönetimi formları sınırı kontrol eder. |
| Eşleşmede uzmanlık farkları ve açık çelişkiler kontrol edilir. Başlığı farklı, açıklaması güçlü adaylar admin incelemesine alınır. | Admin yanıtında `title_review` alanı bulunur. Bu adaylar kalite kontrolü kapsamında kalır. Migration gerekmez. | Admin ekranı başlık uyuşmazlığını gösterir. |
| Mesajlar ekranı | `GET /conversations?include_preview=true` karşı tarafın adını, varsa avatar adresini ve son mesajı döndürür. Migration gerekmez. | Masaüstünde iki sütun, mobilde ayrı liste ve sohbet görünümü kullanılır. Önizlemeler için güncel API sürümü gerekir. |
| [Eşleşme senaryoları](backend/tests/test_match_scenarios.py) | Halil ve Ali, 12 çiftle üç eşleşme modunu sınayabilir. `MATCH_TEST_URL` yalnızca boş, migration uygulanmış yerel bir test veritabanına bağlanmalı. Test 24 profil oluşturur ve MiniLM kullanır. | Karşıyaka ve Balçova aynı ilde eşleşti. Hibrit mod ilanların ilini değerlendirir. Onaylı bir ilan değişirse yeniden inceleme gerekir. |
| Hizmet ve ihtiyaç formlarında alt kategori seçimi | Katalog seçimi `skill_id` ile, Diğer seçimi `title` ve `category_id` ile kaydedilir. Migration gerekmiyor. | İki form da Keşfet kataloğunu kullanır. Ana kategori değiştiğinde alt kategori yeniden seçilir. |
| Ana sayfadaki videonun altından üç sloganlı mavi şerit kaldırıldı. | API, şema, migration, demo verisi ve kurulum değişmedi. | Şerit ve mobil stilleri kaldırıldı. Video ve kategori bölümleri korundu. |
| Keşfet arama koşulları ve sayfa numarası URL’de saklanır. Giriş formları otomatik doldurmayı, açılır pencereler klavye ve ekran okuyucuyu destekler. | Mevcut arama API’si kullanılır. Şema, migration, demo verisi veya kurulum değişikliği gerekmez. | Filtreli Keşfet bağlantısını yenileyip sonuçları kontrol et. Mobil menüyü küçük ekranda, video duraklatmayı ve klavye ile içeriğe geçişi dene. |
| Profil fotoğrafı yüklenemezse kullanıcı yeniden deneyebilir veya fotoğrafsız devam edebilir. | Mevcut profil, konum ve görsel API’leri kullanılır. Şema, migration, demo verisi ve kurulum değişikliği gerekmiyor. | Profil kurulumunda `PUT /users/me/avatar` için 503 yanıtıyla iki seçeneği de dene. Fotoğrafı tekrar yüklerken kaydedilmiş profil alanları yeniden gönderilmez. |
| Ortak Supabase hizmet kataloğunda 14 kategori ve 227 beceri var. Altı eski becerinin kimliği korundu. | Ayrı veritabanında şema kurulduktan sonra `backend/db/service_catalog.sql` çalıştırılır. API alanları aynı kalır. | Kategori ve beceri seçimlerinde API’nin döndürdüğü kimlikler kullanılabilir. Eski İngilizce demo adları Türkçe görünür. |
| Ortak Supabase konum kataloğu HGM 2026 listesine göre 81 il ve 973 ilçe içerir. | Ayrı veritabanlarında 008 sonrasında `backend/db/turkiye_locations.sql` uygulanabilir. İl plaka koduyla, ilçe il kimliği ve adıyla eşleştirilir. | API bağlantılı seçimlerde iller `/cities`, ilçeler `/cities/{id}/districts` üzerinden gelir. İkinci istekte ilk yanıttaki veritabanı kimliği kullanılır. |
| 013 ile onaylanan dört ilanın kimlikleri, kart türü ve inceleme süresi kaydedilir. | Onaylı mod önce onay kararını ve güncel ilan içeriğini doğrular, ardından kullanıcı önceliğine göre sıralar. Ayrı veritabanlarına 012 sonrasında 013 uygulanır. | Admin listesinde her sayfanın düşük puan ve koşul uyuşmazlığı gruplarından ayrı ayrı %10 kontrol örneği gösterilir. Sayı yukarı yuvarlanır. Örneğe verilen olumlu karar kalite ölçümüne katılır. |
| Hibrit eşleşmede iki tarafın özel ilan başlıkları kullanılır. Başlık boşsa katalog adı geçerlidir. |  açıklama ile başlığın 2:1 ağırlığı korunur. Şema, migration ve demo verisi değişmedi. | Mevcut başlık alanı yeterli. API ve kurulum değişmedi. |
| Anlamsal adaylar, çift yönlü gerekçe ve admin kararları eklendi. | Ortak Supabase üzerinde 012 uygulandı. Ayrı kurulumlarda 012 gerekir. İşlem başına 4096 vektör önbelleğe alınır. | Admin menüsünde Eşleşme onayları ekranı ve önerilerde reason alanı kullanılır. |
| Hibrit modda ihtiyaç önceliği yüksek, normal, düşük sırasıyla uygulanır. Boş değer normal sayılır. | Kullanıcı listesinde oturum sahibinin, PostgreSQL admin önizlemesinde iki tarafın yüksek olan önceliği kullanılır. Uygunluk, puan, şema, migration ve demo verileri değişmedi. | API sırasını koruyun. Yüksek öncelikli bir ihtiyaç daha düşük puanla önce görünebilir. Yeni alan veya kurulum gerekmiyor. |
| Hibrit motor iki yönde de minimum deneyimi kontrol eder. Eşit veya daha yüksek seviye puanı değiştirmeden geçer. | Seviye istenmişse düşük veya eksik deneyim otomatik öneriyi engeller. Önizlemede bu kartlar işaretlenir. Yanıt biçimi, exact modu, şema, migration ve demo verisi değişmedi. | “Aranan deneyim seviyesi” en düşük kabul edilen seviyedir. Boş veya “Fark etmez” seçimi kısıt koymaz. Form ve yerel kurulum değişmedi. |
| [Ortak Supabase şeması](docs/database-design.md#ortak-supabase-şeması) 004–011 migration’larıyla güncellendi. Demo kaydı eklenmedi. | Ortak veritabanında dosyaları tekrar çalıştırmayın. Ayrı kurulumlarda eksik migration’ları numara sırasıyla uygulayın. | Kategori moderasyonu, profil ve ilan alanları, engelleme ve portföy tabloları hazır. Yerel arayüz kurulumu değişmedi. |
| [Ali + Halil entegrasyonu](backend/app/services/match_candidates.py) eşleşmelerde onaylı kategorileri, duraklatma ve çift yönlü engellemeyi dikkate alır. | Hibrit sorgu artık ortak veritabanındaki discoverable_services, user_blocks ve paused_at alanını kullanıyor. | Eşleşme yanıt alanları değişmedi. Gizli veya duraklatılan ilanlar ile engellenen hesaplar önerilmez. |
| [Hibrit eşleşme servisi](backend/app/services/semantic_matching.py) isteğe bağlı olarak `GET /matches` sonuçlarını iki yönlü puanlar ve sıralar. | Ali için varsayılan `exact` korunur. Onay gereken kurulumlarda reviewed modu seçilir. Şema, migration ve demo verisi değişmedi. | Nesibe için alanlar ve 0–1 puan ölçeği aynı. Hibrit modda uygun bulunmayan adaylar görünmez. Model yüklenemezse puanlama isteyen çağrı 503 döner. |
| [100 hizmetlik stres testi](backend/experiments/challenge.py) 710 sentetik takası sınar. Yön eşiği 50, harmonik alt sınır 60 iken temkinli kural 310 uygun takasın 307’sini önerdi. 300 uygunsuz ve 100 belirsiz örneği otomatik önermedi. | Yerel deneyde ters yön sabit ve uygun. Amaç ve seviye bilinmiyor. Kurallar aynı örneklerde geliştirildi. API, şema, migration ve demo verisi değişmedi. | Bekletme yalnızca deneyde simüle edildi. Arayüz ve yerel kurulum değişmedi. |
| [PostgreSQL eşleşme önizlemesi](backend/experiments/README.md#postgresql-ile-salt-okunur-önizleme) aktif karşılıklı ilanları iki yönde puanlar. | Ali için yeni sorgu salt okunur. `/matches`, admin kararları, şema, migration ve demo kayıtları değişmedi. | Nesibe için API ve ekran değişikliği yok. Yerel model kuruluysa backend dizininde `python -m experiments.preview_db` yalnız toplamları gösterir. |
| [Admin inceleme demosu](backend/experiments/README.md#admin-inceleme-demosu) 80 sentetik karttan 40 öncelikli aday ve 5 kontrol örneğini günlük listeye alır. 35 kart ayrı sekmede kalır. | Ali ile admin yetkisi, karar kaydı ve önerinin ne zaman gösterileceği netleştirilmeli. API, şema, migration ve demo veritabanı değişmedi. | Nesibe için iki yönlü kart, gerekçe ve karar akışı yerel prototipte. Mevcut arayüz değişmedi. Model kuruluysa backend dizininde `python experiments/review.py` çalıştırılır. |
| [Hibrit eşleşme deneyi](backend/experiments/README.md#hibrit-eşleşme) 80 yeni sentetik takasta 40 uygun ve 40 uygunsuz teklifi ayırdı. Önceki 710 senaryoda 3 uygun öneri kaçtı. | MiniLM ve Türkçe koşul kontrolleri çevrimdışı çalışıyor. Ali için API, şema, migration ve demo verisi değişikliği yok. | Nesibe için form veya kurulum değişikliği yok. Üretimdeki eşleştirme aynı kaldı. |
| [İkinci model karşılaştırması](backend/experiments/rerank.py) 16 yeni sentetik istekte 32 takası sınar. Doğru/yanlış kabul sayıları mevcut deney modelinde 16/16, Cross-Encoder ile 13/12, çelişki kontrolüyle 6/3 oldu. | Otomatik eleme önerilmiyor. API, şema, migration ve demo verisi değişmedi. | Arayüz değişmedi. Ek model dosyaları sadece yerel deney için gerekli. |
| [Günlük dil testi](backend/experiments/holdout.py) 24 yeni sentetik istek için aynı başlıkta uygun ve yanıltıcı teklifleri karşılaştırır. 50/60 eşiklerinde 24 uygun ve 23 uygunsuz takas kabul edildi. Uygun teklif 19 kez daha yüksek puan aldı. | Ters yön her iki aday için aynı uygun tekliftir. Önceki sıfır hata sonucu bu örneklere taşınmadı. API, şema, migration ve demo verisi değişmedi. | Deney çevrimdışı. Form ve yerel kurulum değişmedi. |
| [Açıklama deneyi](backend/experiments/descriptions.py) aynı 12 sentetik ihtiyacın kısa ve ayrıntılı ifadelerini karşılaştırır. | Deneyde seviye bilinmiyorsa açıklama ve başlık ağırlıkları orantılı dağıtılır. | 30–500 karakter önerisi deney aşamasında. Mevcut API 1–500 karakter kabul ediyor. |
| [Amaç ve seviye deneyi](backend/experiments/descriptions.py) 24 sentetik takasta her yön için 50–75 puanı tarar. Harmonik ortalama alt sınırı 60. Yön başına 60 puanda filtreler 12 doğru takası korudu, yanlışlar 7’den 2’ye indi. Ürün çekimi ile rötuş, saç ve makyaj ile yalnız saç kesimi karıştı. | Amaç ve bilinen seviye uyuşmazlığı deneyde takası eler. API, şema, migration ve demo verisi değişmedi. | Amaç elle etiketlendi, seviye yalnızca 3 senaryoda biliniyor. Form ve yerel kurulum değişmedi. |
| [Eşik deneyi](backend/experiments/stress.py) eklendi. Türkçe eşleşme deneyinin kurulumundan sonra depo kökünden `backend\.venv\Scripts\python.exe backend/experiments/stress.py` çalıştırılır. | 32 sentetik talep, uygun ve yanıltıcı tekliflerle karşılaştırılır. Eşikler deney amaçlıdır. | Deney, Keşfet kataloğundaki başlıkları okur ve arayüzden bağımsız çalışır. |
| [Çift yönlü eşleştirme deneyi](backend/experiments/matching.py) sentetik Türkçe ilanlarla birden fazla takas seçeneğini karşılaştırır. | Deney bağımsız çalışır. Mevcut `GET /matches` beceri ID’lerine göre eşleştirir. | Aynı kişi için alternatif takasların tek kartta gösterilmesi değerlendirme aşamasında. |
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
| Ana sayfa ve Keşfet videoları beyaz üst menünün hemen altında başlar. | API, şema, migration, demo verisi ve kurulum değişmedi. | İki sayfa da giriş ekranıyla aynı üst menü stilini kullanıyor. |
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

**Yayındaki e-posta göndericisi.** Yeni proje Gmail hesabında iki adımlı doğrulamayı aç ve FastAPI için bir Google uygulama şifresi oluştur. Barındırılan FastAPI’nin ortam ayarlarına şu değerleri gir. Kullanıcılar hangi cihazdan bağlanırsa bağlansın aynı FastAPI gönderici hesabını kullanır. [Google uygulama şifresi](https://support.google.com/accounts/answer/185833?hl=tr)

| FastAPI ortam değişkeni | Değer |
| --- | --- |
| `AUTH_EMAIL_CODE_MODE` | `smtp` |
| `AUTH_EMAIL_CODE_KEY` | Yeni kurulumda rastgele en az 32 karakter. Yalnızca göndericiyi değiştirirken mevcut değeri kullan. |
| `VERIFICATION_SMTP_HOST` / `VERIFICATION_SMTP_PORT` | `smtp.gmail.com` / `465` (TLS) |
| `VERIFICATION_SMTP_USER` / `VERIFICATION_SMTP_FROM` | Yeni proje Gmail adresi |
| `VERIFICATION_SMTP_PASSWORD` | Yeni hesabın Google uygulama şifresi. Yalnızca backend’in gizli ortam ayarında sakla. |

Canlı frontend’de `VITE_API_URL` değerini HTTPS FastAPI adresine, `VITE_EMAIL_CODE_AUTH` değerini `true` yap. Frontend adresini FastAPI’de `FRONTEND_ORIGINS` listesine ekle. Sunucu yapılandırması değişince yeni dağıtım yap. Canlı sitede yeni bir test hesabıyla kod gönderip gelen e-postanın gönderici adresini kontrol et ve kodu girerek kaydı tamamla. [Vercel ortam değişkenleri](https://vercel.com/docs/environment-variables) · [Vercel SMTP desteği](https://vercel.com/kb/guide/sending-emails-from-an-application-on-vercel)

### Vercel demo kurulumu

Güncel ekip dalından aynı GitHub deposunu iki Vercel projesine bağla. FastAPI projesinin kök klasörü `backend`, uygulama girişi `app/main.py` olsun. Vite projesinin kök klasörü `frontend`, derleme komutu `npm run build`, çıktı klasörü `dist` olsun. [Vercel FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) · [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite)

İlk yayında Halil, ortak Supabase şemasını ve TLS bağlantısını doğrular. Backend’in `DATABASE_URL` ve varsa Supabase Storage ayarları yalnızca backend’in gizli değişkenlerinde tutulur. İlk kayıt ve takas provası için `MATCHING_MODE=exact` kullanılır. Hibrit eşleşmeyi yayına almadan önce MiniLM modelinin ve bağımlılıklarının dağıtım paketinde çalışması ayrıca doğrulanır. [Supabase bağlantı seçenekleri](https://supabase.com/docs/guides/database/connecting-to-postgres)

Önce backend’de `/health`, `/skills` ve `/auth/email-code/status` uç noktalarını aç. Ardından canlı frontend’de bir e-posta doğrulama kodu alıp kaydı tamamla. Bu adımlardan sonra ders demosu için Vercel’in verdiği adres kullanılabilir.

**API girdi ve yük sınırları.** Sunucu metin uzunluklarını, izinli değerleri ve ID aralıklarını doğrular. Yazma gövdeleri 32 KiB, profil ve portföy görselleri 3 MB, istek adresi 8 KiB ile sınırlıdır. Gövdenin 15 saniye içinde tamamlanması gerekir. Bir IP dakikada 60 yazma isteği gönderebilir. Her FastAPI worker’ı en fazla 32 eşzamanlı API isteği alır. Sınır aşımında `413`, `414`, `429` veya geçici yoğunluk için `503` döner. `429` ve yoğunluk `503` yanıtlarında `Retry-After` bulunur.

**Halil ve Nesibe için dağıtım notu.** Arama bir istekte en fazla 100 kayıt döndürür ve `offset` en fazla 10.000 olabilir. PostgreSQL’de API işlemlerinde sorgu süresi 5 saniye, kilit bekleme süresi 2 saniyedir. Bu sürüm için SQL migration gerekmez. Birden fazla worker veya sunucu açıldığında IP sınırı her süreçte ayrı tutulur. Paylaşılan hız sınırını ters vekilde yapılandırın ve istemci IP bilgisini yalnız güvenilen vekilden kabul edin. [PostgreSQL sorgu sınırları](https://www.postgresql.org/docs/current/runtime-config-client.html#RUNTIME-CONFIG-CLIENT-STATEMENT)

Gönderici ayarları olmadan doğrulama akışını test etmek için geçici bir yerel PostgreSQL veritabanına migration 001 ve 004’ü uygula. `POSTGRES_EMAIL_TEST_URL` ile bu veritabanını gösterip `backend/` dizininde `python -m pytest tests/test_email_verification.py` çalıştır. Test e-posta teslimini taklit eder.

Ortak Supabase geliştirme veritabanında 23 uygulama tablosu, 10 araştırma tablosu ve iki görünüm var. Üç migration bu ortamda uygulanmış durumda. Boş bir geliştirme veritabanı kurarken migration’ları numara sırasıyla ve her dosyayı ayrı bir transaction içinde çalıştırın. [Veritabanı tasarımı ve kurulum](docs/database-design.md)

Backend’in PostgreSQL depolarını kullanması için bağlantı adresini `backend/.env` içindeki `DATABASE_URL` alanına girin ve Uvicorn’u yeniden başlatın. Swagger’dan `GET /skills`, `POST /users` ve `GET /search` ile doğrulayabilirsiniz. Yazma senaryoları için ayrı bir geliştirme veritabanı kullanın. [API sözleşmesi](docs/api-design.md)

Manuel arama da ilan deposunu kullanıyor. PostgreSQL’e geçişte beceri adı ve ilan açıklaması eşleşmesi ile tür filtresi için mevcut API davranışını referans al. [Arama sözleşmesi](docs/api-design.md#manual-search-mock-contract)

Halil’le çalışırken önce [Mahmut’un çalışma talimatlarını](AGENTS.md), veritabanı taslağını ve API sözleşmesini oku. Şema kararlarında ID tipini, profil–beceri–ilan ilişkilerini ve takas geçmişinin korunmasını Ali’yle netleştir. API alanlarını ve demo verilerini etkileyen kararların Nesibe’ye etkisini yukarıdaki tabloya işle.

## Hibrit eşleşmeyi etkinleştirme

Model ağırlıkları ve kişisel `backend/.env` dosyası Git’e eklenmez. Hibrit modu kullanacak ekip üyeleri Python 3.13 ile oluşturulmuş backend sanal ortamında aşağıdaki kurulumu bir kez yapabilir. PowerShell komutlarını depo kökünde çalıştırın.

```powershell
& .\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements-matching.txt
$modelDir = 'backend/.venv/matching-model'
New-Item -ItemType Directory -Force $modelDir | Out-Null
$modelUrl = 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900'
curl.exe -fsSL "$modelUrl/tokenizer.json" -o "$modelDir/tokenizer.json"
curl.exe -fsSL "$modelUrl/onnx/model_quantized.onnx" -o "$modelDir/model_quantized.onnx"
```

`backend/.env` içinde `MATCHING_MODE=hybrid` ayarlayıp backend’i yeniden başlatın. Model olmadan çalışmak için `MATCHING_MODE=exact` kullanın. Bu ayar belirtilmediğinde de `exact` seçilir.

Hibrit mod oturum sahibinin iki yönde aynı kategorideki ilk 500 aktif kombinasyonu, önce birebir beceri eşleşmelerini alarak inceler. Her iki yönde açıklama ve başlık benzerliğini 2:1 ağırlıkla birleştirir. Şehir, teslim biçimi ve açık metin çelişkileri kontrol edilir. İki yön ve harmonik ortalama en az 45 olmalıdır. Teklif çifti başına en iyi sonuç seçilir. En fazla 100 öneri önce ihtiyaç önceliğine, aynı öncelikte azalan uyum puanına göre döner. Bu mod önerileri doğrudan gösterir, admin onayı beklemez. Model ilk adayda yüklenir ve ilan metinleri dış servise gönderilmez.

## Türkçe eşleşme deneyi

Depo kökünden PowerShell ile çalıştırın. Deneydeki profiller sentetiktir. Model, her hizmet için sunum biçimi ve şehir bakımından uygun talepler arasından en yüksek kosinüs benzerliğini alır. İki yönün harmonik ortalaması takas puanını verir. Profil karşılaştırmasında önce her yöndeki teklif puanlarının ortalaması alınır. Öneri için en az 60 toplam puan ve her iki yönde ayrı ayrı 50–90 arası deneme eşikleri kullanılır. Bu değerler ön deneme içindir.

```powershell
& .\backend\.venv\Scripts\python.exe backend/experiments/matching.py
```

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
