# Frontend

Owner: Nesibe. React, Vite, JavaScript, CSS, Lucide, Poppins.

## Yerel çalıştırma

Node.js 22.12+ veya güncel LTS sürümü ile bu dizinde çalıştırın.

```sh
npm.cmd ci
.\baslat.cmd
```

Windows'ta ilk kurulumdan sonra `baslat.cmd` dosyasına çift tıklayın. Site açıksa mevcut sunucuyu kullanır. Diğer sistemlerde `npm ci` ve `npm run dev` kullanın. `npm.cmd run build` üretim dosyalarını `dist/` klasörüne yazar. `npm.cmd run preview` bu derlemeyi sunar. `npm.cmd test` Microsoft Edge ile Playwright testlerini çalıştırır. Test sunucuları sırasıyla 5189, 5190 ve 5191 portlarında API’siz demo, API bağlantılı sayfalar ve e-posta kodu akışını sınar.

## API adresi verilmeden çalışan demo

- **Örnek uygulamayı aç** bağlantısı katalog, filtreler, portföy, ilanı pasife alma, örnek eşleşmeler ve takasları sentetik verilerle açar. **Gerçek hesaba dön** bağlantısı şifreli girişe döner.
- Ana sayfa, üyelik ve giriş, e-posta doğrulama, şifre kurtarma, dört adımlı profil oluşturma, Keşfet, hizmet detayları ve profil görünümü hazır. Profilde çizgili sekmeler, örnek ilanlar, portföy ve yayımlanmış yorumlar bulunur. Kendi demo profilinin dışarıdan erişilen bir adresi yoktur.
- Örnek e-posta ve şifreyle deneyin. Gerçek hesap açılmaz, şifre kaydedilmez. Üyelikte en az sekiz karakter, bir büyük harf ve bir rakam geçici kurallardır. E-posta bağlantıları ekrandaki demo düğmesiyle canlandırılır.
- Profil verisi ve engellemeler sekme oturumunda saklanır. Çıkışta silinir. Beni hatırla yalnızca demo giriş işaretini saklar. Teklifler sayfa yenilenene kadar bellektedir. Arama, görseller ve yorumlar örnek veridir. Profil düzenlemesi örnek dizine ilan yayımlamaz. Mesaj ve şikâyet formları sunucuya gönderilmez. Engelleme, yetkilendirme ve yorumların yayımlanması gerçek servislerde ayrıca doğrulanmalıdır.
- Eşleşme denemek için İngilizce konuşma pratiği sunup Logo tasarımı isteyin. Demo karşılıklı ad eşitliğine bakar. AI, mesajlaşma, e-posta, moderasyon, tam takas yönetimi, sosyal bağlantılar ve hukuki metinler henüz bağlı değildir.
- Örnek fotoğrafların kaynakları ve lisansı [SOURCES.txt](public/photos/SOURCES.txt) dosyasındadır.

### Demo hizmet ve portföy yönetimi

**Profilim** sayfasında ilgili sekmeden **Hizmet ekle** veya **İhtiyaç ekle** seçeneğini kullanın. Kartın sağ üstündeki üç noktadan düzenleme, silme ve durum değiştirme işlemlerine erişilir. Pasif kayıtları yalnızca sahibi görür.

**Hizmetler** sekmesinde ilgili karttan **Portföy ekle** ile çalışma kaydedin. **Hizmeti incele** o hizmete bağlı çalışmaları açar. Çalışmanın üç nokta menüsünden düzenleme ve silme yapılabilir. Eski portföy sekmesinin bağlantısı Hizmetler’i açar. Önceden eklenen veya hizmeti silinen çalışmaları **Hizmete bağlanmamış çalışmalar** bölümünde düzenleyerek bir hizmete bağlayabilirsiniz.

Bu ekran yalnızca yerel demo verisine yazar. İlan durumu, seviye, öncelik, hizmet biçimi ve portföy yükleme kuralları sunucuyla netleştirilmeli. Görsel başına 5 MB sınırı bu demoya özgüdür. İzinler ve kayıt sahipliği sunucuda doğrulanmalıdır.

### Demo eşleşmeleri

`/#/eslesmeler` ekranında aktif hizmetler ve ihtiyaçlar iki yönde de adlarına göre karşılaştırılır. Çevrim içi hizmetler için iki tarafın da çevrim içi çalışabilmesi gerekir. Yüz yüze öneriler aynı il ve uyumlu hizmet biçimi gerektirir. Bu kurallar yalnızca demo içindir. Tercihleri düzenlemek profil konumunu ve kayıtların hizmet biçimini de değiştirir. Gizlenen kişiler sekme oturumunda saklanır. Engellenen kişiler önerilmez.

Örnek profil, eşleşme olmadığında **Örnek eşleşmeleri gör** ile açılır ve kendi kayıtlarınızı değiştirmez. Teklif göndermeyi kendi kayıtlarınızla deneyin. Kartlardaki puan ve açıklamalar örnek veridir. Gerçek model çalıştırılmaz. API sözleşmesi kesinleştiğinde `src/services/matchingService.js` üzerinden sunucunun sağladığı puan ve açıklama kullanılmalıdır. Taslaktaki puan ölçeği henüz kesinleşmemiştir.

## Backend servislerini tarayıcıdan kullanma

**Nesibe ve Halil için mesaj ve takas testi.** API modunda Mesajlar, Takaslarım ve Bildirimler ekranları açıkken son bildirimi 10 saniyede bir ve sekmeye dönüldüğünde kontrol eder. Yeni bir bildirim geldiğinde ilgili listeyi yeniler. Halil ortak PostgreSQL’de `009_community_services.sql` içindeki `notify_message` ve `notify_offer` tetikleyicilerinin etkin olduğunu doğrulasın. Nesibe iki ayrı tarayıcı oturumunda alıcının mesaj ve takas ekranlarını açık tutup diğer hesaptan mesaj ve teklif göndersin. Yeni kayıtların Yenile düğmesine basmadan göründüğünü kontrol etsin. Otomatik tarayıcı testi için `npm.cmd test -- tests/community.spec.js` çalıştırılabilir.

### E-posta koduyla gerçek kayıt

**Kayıt ekranını yenileme testi.** Nesibe, kodu doğruladıktan sonra sayfayı yenileyip **Profilini oluştur** düğmesinin kaldığını kontrol etsin. Profil kurulumunun ikinci adımını da yenile. Geçerli oturumla aynı adım açılır. Oturum henüz yüklenirken giriş formu gösterilmez. Bu akışı `tests/email-code.spec.js` doğrular.

**Oturum geri yükleme.** Ana sayfa, Keşfet, Profilim, Eşleşmeler, Takaslarım, Mesajlar, Bildirimler ve Engellenen kullanıcılar sayfaları yenilendiğinde mevcut oturum doğrulanır. Geçici bağlantı hatasında kullanıcı aynı sayfada **Tekrar dene** seçeneğini görür. API oturumu `401` ile reddederse yeni giriş gerekir. Tarayıcı depolaması site adresine bağlı olduğundan testi aynı alan adında yapın.

Yerel PostgreSQL veritabanına 001–006 migration’larını uygula. Backend’de `AUTH_EMAIL_CODE_MODE=smtp` ve rastgele en az 32 karakterlik `AUTH_EMAIL_CODE_KEY` ayarla. `VERIFICATION_SMTP_HOST`, `VERIFICATION_SMTP_PORT`, `VERIFICATION_SMTP_USER`, `VERIFICATION_SMTP_FROM` ve `VERIFICATION_SMTP_PASSWORD` alanları backend’de kalır. Frontend’e `VITE_API_URL` ve `VITE_EMAIL_CODE_AUTH=true` ver.

**Üye ol** sayfasında adını, e-postanı ve şifreni gir. Gmail SMTP kullanılıyorsa doğrulama kodu gönderici Gmail hesabından gelir. Altı haneli kodu onaylayınca PostgreSQL profili ve 12 saatlik oturum oluşturulur. Sonraki girişlerde e-posta ve şifre kullanılır. **Şifremi unuttum** ekranı, önceki sürümde yalnızca e-posta koduyla hesap açmış kullanıcıların şifre belirlemesini de sağlar. Kodlar 10 dakika geçerlidir ve beş yanlış denemede kapanır. Aynı adrese yeniden kod göndermek için 60 saniye bekle.

Gmail kullanıyorsan `smtp.gmail.com` ve `465` ayarlarını kullan. Gönderici adresini `VERIFICATION_SMTP_USER` ve `VERIFICATION_SMTP_FROM` alanlarına, Google uygulama şifresini yalnızca backend’in Git dışında kalan `.env` dosyasına gir. Ali’nin Windows demo başlatıcısı ve kayıtlı gönderici ayarları onun bilgisayarında bulunur. [Google uygulama şifresi](https://support.google.com/accounts/answer/185833?hl=tr)

### Yerel örnek kullanıcıyla geliştirme

1. Backend’in `.env` dosyasında `FRONTEND_ORIGINS=http://127.0.0.1:5173` ayarla. Yerel PostgreSQL kullanıyorsan `DATABASE_URL` değerini gir. Takas, eşleşme ve yorumlar için migration 001–002, e-posta doğrulaması için 004 gerekir. Demo beceri kataloğu için `backend/db/demo_seed.sql` dosyasını uygula.
2. `frontend/.env.local` dosyasında backend adresini, örneğin `VITE_API_URL=http://127.0.0.1:8000` olarak ayarla. Vite’ı yeniden başlat ve [ana sayfayı](http://127.0.0.1:5173/) aç.
3. Yerel PostgreSQL üzerinde yazma işlemleri için backend’de `PROFILE_DEMO_MODE=local` ve `PROFILE_DEMO_ACTORS=local`, frontend’de `VITE_LOCAL_DEMO_ACTORS=true` ayarla. Uvicorn’u loopback adresinde `--no-proxy-headers` ile çalıştır. Giriş sayfasından **Yerel demo ile giriş yap** düğmesini kullan. İki kullanıcıyla denemek için ayrı tarayıcı oturumlarında iki demo profili oluşturup doğrulama bağlantılarını aynı oturumlarda aç.
4. E-posta bağlantıları için backend’de `VERIFICATION_FRONTEND_URL=http://127.0.0.1:5173/verify-email` ve SMTP ayarlarını gir. E-posta bağlantısı Nesibe’nin doğrulama ekranını açar. **E-postamı doğrula** düğmesi bağlantıyı backend’e gönderir.

- **Keşfet ve hizmet detayı** etkin ilanları API’den okur. Ana sayfanın sekiz kategori kartı korunur. Keşfet’in 13 kategorisi, 224 hizmeti ve alternatif adları `src/discoverCatalog.js` içindedir. `/skills` adları kataloğa bağlanır, eşleşmeyenler Diğer altında görünür. Sonuçlar `/search` içindeki `skill_id` ile ayrılır. Filtreler ve sıralama API modunda yalnızca dönen verileri kullanır. Konum, biçim, seviye, puan ve takas sayısı eksik olduğunda ilgili filtre sonuç vermeyebilir veya sıralama değişmeyebilir.
- Her hizmetin `id`, `slug`, `name`, `aliases` ve `categoryIds` alanları vardır. Birden fazla grupta aynı ad kullanıldığında tek kayıt oluşur. Sağlıklı Yaşam için `credentialType` ileride tanımlanabilecek yeterlilik türünü belirtir. Şu an boştur ve kullanıcı doğrulaması yapılmaz.
- **Profilim** ad ve tanıtımı API’ye kaydeder. Profil fotoğrafı, konum, portföy, kategori, ilan biçimi, deneyim seviyesi ve öncelik API bağlı modda hesap bazında bu tarayıcıda saklanır. İlan formundaki metin alanına katalogdaki bir ad yazılır. Uygulama eşleşen `skill_id` değerini API’ye gönderir ve katalog dışında kalan adı formda belirtir.
- **Eşleşmeler ve Takaslarım** karşılıklı beceri önerilerini, teklifleri, durum geçişlerini ve iki taraflı değerlendirmeleri kullanır. Uygun işlemler, kullanıcının gönderen veya alıcı olması ve takas durumuna göre görünür.
- E-posta kodu gerçek oturum açar. Mesaj ve şikâyet formları örnek olarak kullanılabilir. Gelişmiş Keşfet filtreleri, sıralamalar ve aktif/pasif ilan işlemleri örnek verilerle denenebilir. Tarayıcıda kaydedilen ilan ve profil ayrıntıları diğer kullanıcılara görünmez ve sunucu eşleşme kuralına katılmaz.

Planned screens: demo user, profile, offered/wanted services, search, reciprocal matches, exchange proposals and status, reviews.
Use the [API contract](../docs/api-design.md) for screens backed by mock data. The Profile, Services and Search APIs can be tried in [local Swagger](http://127.0.0.1:8000/docs) when their backend code is present on the running branch. Agree API base URL, CORS origins and authentication with the backend team.

## Nesibe — Frontend ve API entegrasyonu

### VS Code için tek prompt

```text
MIS 411 Hizmet Takası projesinde Nesibe’yim. Ali’nin gönderdiği son sürümü bu bilgisayarda açıp görmek istiyorum. Terminalden https://github.com/malidinc3/hizmet-takas-repo deposunun origin/feature/frontend-api-integration dalını getir. Önce mevcut değişiklikleri kontrol et. Çalışmam varsa ona dokunmadan ayrı bir worktree veya klasörde dalı aç. Proje klasörünü VS Code’da aç. frontend/README.md ve backend/.env.example dosyalarını incele. Gereken bağımlılıkları kur, frontend’i çalıştır ve tarayıcıda ana sayfayı aç. Benim yerime komutları sen çalıştır.

SMTP ayarlı bir ekip backend’i veya hazır yerel ayar varsa onu kullan. VITE_API_URL ve VITE_EMAIL_CODE_AUTH=true ayarlarıyla Üye ol ekranını aç ve /health ile /auth/email-code/status uç noktalarını doğrula. SMTP ya da PostgreSQL hazır değilse kurulumu bekletmeden tarayıcı demosunu aç. Son e-posta kodu ekranını da görmek için yerel FastAPI’yi aşağıdaki önizleme modunda ayrı bir portta başlat. Bana açtığın adresi, commit kimliğini ve gerçek e-posta gönderiminin kullanılabilir olup olmadığını söyle. Güncel sürümü açmakla yetin ve değişikliklerimi koru.
```

Yeni frontend çalışmasına başlarken taban olarak `origin/feature/frontend-api-integration` dalının güncel commit’ini kullan. Mevcut yerel çalışmalarını koru ve yeni değişiklikleri bu tabandan açtığın kendi çalışma dalına ekle.

E-posta kodu ekranını canlı gönderici olmadan incelemek için backend dizininde mevcut sanal ortamdan aşağıdaki komutu çalıştır. İki port boşsa 8000 ve 5173 kullanılabilir.

```powershell
python -c "import uvicorn; from app.main import create_app; uvicorn.run(create_app(verification_settings={'AUTH_EMAIL_CODE_MODE':'smtp'}, frontend_origins=('http://127.0.0.1:5173',)), host='127.0.0.1', port=8000, proxy_headers=False)"
```

Frontend terminalinde `$env:VITE_API_URL='http://127.0.0.1:8000'` ve `$env:VITE_EMAIL_CODE_AUTH='true'` ayarla. `npm.cmd run dev` çalıştırıp [Üye ol](http://127.0.0.1:5173/#/uye) sayfasını aç. Önizlemede `/auth/email-code/status` değeri `available: false` döner. SMTP ayarlı backend’e geçince aynı ekran gerçek kod isteği yapar.

- E-posta doğrulama ekranında `POST /auth/email-verification/request` için `202` geldiğinde genel bir bilgilendirme göster. `/verify-email` sayfasında bağlantının `#token` değerini oku ve kullanıcı onaylayınca `POST /auth/email-verification/confirm` çağrısını yap. `204` başarı, `400` yeniden bağlantı isteme durumudur. [E-posta doğrulama sözleşmesi](../docs/api-design.md#e-posta-doğrulama)

- Hizmet formundaki beceri seçeneklerini `GET /skills` yanıtından al. İlan oluştururken `skill_id`, `type` (`offered` veya `wanted`) ve `description` gönder. İlanın `user_id` alanını sunucu belirler.
- Genel kullanıcı profili `id`, `name` ve `bio` döndürür. Kendi profil yanıtında ayrıca `email` bulunur. `PATCH /users/me` ile `name` ve `bio` düzenlenebilir.
- PostgreSQL bağlantısı ayarlı backend’de profil verisi yeniden başlatma sonrası korunur. Profil isteği 503 dönerse geçici bağlantı hatası durumunu göster. Uzak PostgreSQL bağlantısında `/users/me` için yerel demo kimliği oluşturulmaz.
- Kendi profilini okumak veya düzenlemek ve ilan yazma işlemlerini denemek için [yerel demo modunu](../README.md#local-profile-demo) aç. Bu mod sabit demo profilini kullanır. Tarayıcı farklı bir origin kullanıyorsa CORS ayarını backend ekibiyle netleştir.
- Arama ekranı için `GET /search` çağrısına isteğe bağlı `q` (en fazla 100 karakter) ve `type` (`offered` veya `wanted`) gönder. Tüm türler seçiliyse `type` parametresini gönderme. Sonuçlar ilan dizisi olarak gelir. Beceri adını göstermek için `skill_id` değerini `GET /skills` yanıtıyla eşleştir. `200` ve boş dizi, sonuç bulunmadığı anlamına gelir. [Arama sözleşmesi](../docs/api-design.md#manual-search-mock-contract)
- Takas ekranı `status`, `sender_confirmed` ve `receiver_confirmed` alanlarını kullanır. Yorumlar iki kullanıcı da değerlendirme gönderince herkese görünür. Eşleşmeler karşılıklı beceri ilanlarından hesaplanır. İki kullanıcıyla denemek için [yerel demo](../README.md#local-profile-demo) adımlarını izle. [API sözleşmesi](../docs/api-design.md#exchanges-reviews-and-matching)

> MIS 411 projesinde Nesibe olarak mevcut arayüzü geliştiriyorum. `feature/frontend-api-integration` dalında `frontend/README.md` ve `docs/api-design.md` dosyalarını oku. `VITE_API_URL` ayarlı olduğunda Keşfet, Profilim, Eşleşmeler, Takaslarım ve e-posta doğrulama kendi sayfalarından FastAPI’ye istek yapar. Ortak istekler `src/services/api.js`, veri uyarlamaları `src/services/community.js` içinde. Yeni özellikleri ilgili sayfanın akışında geliştir. Profil ve ilan formlarına sunucu alanı eklemeden önce Halil ve Ali ile sözleşmeyi netleştir. `npm.cmd test` ile API’li ve API’siz akışları sına.
