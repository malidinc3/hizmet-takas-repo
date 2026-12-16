# Frontend

Owner: Nesibe. React, Vite, JavaScript, CSS, Lucide, Poppins.

## Yerel çalıştırma

Node.js 22.12+ veya güncel LTS sürümü ile bu dizinde çalıştırın.

```sh
npm.cmd ci
.\baslat.cmd
```

Windows'ta ilk kurulumdan sonra `baslat.cmd` dosyasına çift tıklayın. Site açıksa mevcut sunucuyu kullanır. Diğer sistemlerde `npm ci` ve `npm run dev` kullanın. `npm.cmd run build` üretim dosyalarını `dist/` klasörüne yazar. `npm.cmd run preview` bu derlemeyi sunar. `npm.cmd test` Microsoft Edge ile Playwright testlerini çalıştırır. Testler ayrı bir Vite sunucusu için 5189 numaralı portu kullanır. API yanıtları test içinde taklit edilir.

## Demo kapsamı

- Ana sayfa, üyelik ve giriş, e-posta doğrulama, şifre kurtarma, dört adımlı profil oluşturma, Keşfet, hizmet detayları ve profil görünümü hazır. Profilde çizgili sekmeler, örnek ilanlar, portföy ve yayımlanmış yorumlar bulunur. Kendi demo profilinin dışarıdan erişilen bir adresi yoktur.
- Örnek e-posta ve şifreyle deneyin. Gerçek hesap açılmaz, şifre kaydedilmez. Üyelikte en az sekiz karakter, bir büyük harf ve bir rakam geçici kurallardır. E-posta bağlantıları ekrandaki demo düğmesiyle canlandırılır.
- Profil verisi ve engellemeler sekme oturumunda saklanır. Çıkışta silinir. Beni hatırla yalnızca demo giriş işaretini saklar. Teklifler sayfa yenilenene kadar bellektedir. Arama, görseller ve yorumlar örnek veridir. Profil düzenlemesi örnek dizine ilan yayımlamaz. Mesaj ve şikâyet formları sunucuya gönderilmez. Engelleme, yetkilendirme ve yorumların yayımlanması gerçek servislerde ayrıca doğrulanmalıdır.
- Eşleşme denemek için İngilizce konuşma pratiği sunup Logo tasarımı isteyin. Demo karşılıklı ad eşitliğine bakar. AI, mesajlaşma, e-posta, moderasyon, tam takas yönetimi, sosyal bağlantılar ve hukuki metinler henüz bağlı değildir.
- Örnek fotoğrafların kaynakları ve lisansı [SOURCES.txt](public/photos/SOURCES.txt) dosyasındadır.

## Hizmet ve portföy yönetimi

**Profilim** sayfasında ilgili sekmeden **Hizmet ekle**, **İhtiyaç ekle** veya **Çalışma ekle** seçeneğini kullanın. Kartın sağ üstündeki üç noktadan düzenleme ve silme işlemlerine erişilir. Hizmetler ve ihtiyaçlar aynı menüden pasif veya aktif yapılabilir. Pasif kayıtlar yalnızca sahibinin profilinde görünür ve eşleşmelere katılmaz. Eski yönetim bağlantıları ilgili profil sekmesine yönlendirilir.

Bu ekran yalnızca yerel demo verisine yazar. İlan durumu, seviye, öncelik, hizmet biçimi ve portföy yükleme kuralları sunucuyla netleştirilmeli. Görsel başına 5 MB sınırı bu demoya özgüdür. İzinler ve kayıt sahipliği sunucuda doğrulanmalıdır.

## Eşleşmeler

`/#/eslesmeler` ekranında aktif hizmetler ve ihtiyaçlar iki yönde de adlarına göre karşılaştırılır. Çevrim içi hizmetler için iki tarafın da çevrim içi çalışabilmesi gerekir. Yüz yüze öneriler aynı il ve uyumlu hizmet biçimi gerektirir. Bu kurallar yalnızca demo içindir. Tercihleri düzenlemek profil konumunu ve kayıtların hizmet biçimini de değiştirir. Gizlenen kişiler sekme oturumunda saklanır. Engellenen kişiler önerilmez.

Örnek profil, eşleşme olmadığında **Örnek eşleşmeleri gör** ile açılır ve kendi kayıtlarınızı değiştirmez. Teklif göndermeyi kendi kayıtlarınızla deneyin. Kartlardaki puan ve açıklamalar örnek veridir. Gerçek model çalıştırılmaz. API sözleşmesi kesinleştiğinde `src/services/matchingService.js` üzerinden sunucunun sağladığı puan ve açıklama kullanılmalıdır. Taslaktaki puan ölçeği henüz kesinleşmemiştir.

## İsteğe bağlı API denemesi

Backend yerelde çalışırken `/openapi.json` içeriğini kontrol edin. `frontend/.env.local` dosyasına `VITE_API_URL=http://127.0.0.1:8000` ekleyip Vite'ı yeniden başlatın. `/#/api` sayfasında arama, beceri listesi, profil görüntüleme, kendi profilini güncelleme ve ilan ekleme, düzenleme, silme denenebilir. İstekler doğrudan seçilen sunucuya gider. Yalnızca yerel test verisi kullanın. CORS izni ve özel işlemler için backend demo kimliği gerekir. Demo giriş ekranı backend kimliği sağlamaz. Ana ekranlar bundan bağımsız sentetik veri kullanır.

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
