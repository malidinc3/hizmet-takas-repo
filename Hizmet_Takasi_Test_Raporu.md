# Hizmet Takası · MIS 411

27 Aralık 2026 · 9be638a ve yerel eşik güncellemesi

## Functional Testing

İşlevsel testler    •    78 test geçti, başarısız veya atlanan test yok

Hizmet Takası’nın kayıt, ilan, arama ve takas işlemleri yerel ortamda sınandı. FastAPI TestClient ile API istekleri gönderildi. Yanıt kodları, dönen veriler, erişim izinleri ve işlem sonrasındaki kayıtlar beklenen sonuçlarla karşılaştırıldı.

### İşlevsel senaryolar ve gözlenen sonuçlar

| Senaryo | Beklenen davranış | Gözlenen sonuç |
| --- | --- | --- |
| Kayıt ve giriş | Doğrulama öncesinde giriş engellenir. Geçerli kodla hesap etkinleşir. | Kayıt 202, doğrulama öncesi giriş 401, doğrulama ve sonraki giriş 200 döndü. |
| Oturum ve şifre | Çıkışla oturum sonlanır. Şifre yenilenince eski şifre geçersiz olur. | Çıkış ve şifre yenileme kontrolleri geçti. Yeni şifreyle giriş sağlandı. |
| Profil | Kullanıcı kendi bilgilerini görebilir. Herkese açık profilde e-posta gizlenir. | Profil okuma ve güncelleme başarılı oldu. Açık profil e-posta içermedi. |
| İlan yönetimi | Hizmet ve ihtiyaç eklenebilir. Başka bir kullanıcı ilanı değiştiremez. | İki ilan türü de kaydedildi. Başkasının ilanını değiştirme ve silme girişimleri reddedildi. |
| Arama | Filtreler uygulanır. Silinen veya duraklatılan ilanlar sonuçlardan çıkar. | Filtreli sonuçlar beklenen kayıtlarla eşleşti. İlan görünürlüğü güncellendi. |
| Kategori onayı | Yeni kategorideki ilan, yetkili onayına kadar gizli kalır. | Bekleyen ilan aramada görünmedi. Admin onayından sonra yayımlandı. |
| Takas | Alıcı kabul eder. İki taraf tamamladığını bildirince takas biter. | İlk onayda durum accepted kaldı. İkinci onayda completed oldu. Yetkisiz erişim 403 döndü. |
| Değerlendirme | Yorumlar iki taraf da yazdıktan sonra yayımlanır. | İlk yorum gizli kaldı. İkinci yorumla yayın gerçekleşti. Tekrar gönderim 409 döndü. |

### Kapsam ve ortam

78 testin dağılımı 25 profil, 5 kimlik doğrulama, 38 ilan ve arama, 3 takas ve 7 topluluk testidir. Sayılar pytest tarafından yürütülen örnekleri içerir. Tabloda temel akışlar özetlenmiştir.

PostgreSQL 16.9 üzerinde geçici veritabanları kullanıldı. 001–014 migration dosyaları yerel ortama uygulandı. pgvector bulunmadığı için 003 içindeki kullanılmayan embedding sütunu yerelde real[] olarak tanımlandı. E-posta teslimi test göndericisiyle taklit edildi. Canlı site ve tarayıcı akışı kapsam dışındaydı.

## AI Matching Testing

Eşleşme motoru    •    33 test geçti, 1 test başarısız oldu

Yerel MiniLM modeliyle başlık ve açıklama benzerliği hesaplandı. Açıklama iki, başlık bir ağırlık aldı. Motor iki yönün puanlarını harmonik ortalamayla birleştirdi. Bir çiftin onaya hazır sayılması için iki yönün de en az 45, ortak puanın en az 45 olması ve engelleyici bir koşul bulunmaması gerekiyordu.

### Otomatik testler

| Test grubu | Geçen | Başarısız | Kontrol edilen davranış |
| --- | --- | --- | --- |
| Anlamsal puanlama | 23 | 0 | Uzmanlık, deneyim, öncelik, yazım düzeltmesi ve modelin kullanılamadığı durumlar. |
| Aday seçimi | 7 | 0 | Teslim biçimi, konum, tekrarlanan teklif çiftleri ve PostgreSQL sorgusu. |
| Admin incelemesi | 3 | 0 | Örnekleme, yetki, karar kaydı ve eski veya tekrarlanan kararlar. |
| Karşılıklı eşleşme | 0 | 1 | 12 senaryoda iki kullanıcı yönü ve üç eşleşme modu karşılaştırıldı. |

### Başarısız senaryo

Hybrid modunda iki kullanıcının da karşı tarafı görmesi bekleniyordu. Her iki kullanıcı için de GET /matches boş liste döndürdü. Bu iki başarısız kontrol, aynı otomatik test içinde yer aldı.

| İhtiyaç | Sunulan hizmet |
| --- | --- |
| İngilizce sohbet ederek konuşmamı geliştirmek istiyorum. | İngilizce günlük konuşma pratiği |
| Akustik gitar çalmayı sıfırdan öğrenmek istiyorum. | Akustik gitar başlangıç eğitimi |

Çiftin genel uyum puanı 86,0/100 oldu. Motor bir yönde hizmet ayrıntılarını farklı kabul ederek specialty işareti verdi. Bu işaret, yüksek puana rağmen öneriyi engelledi. Aynı senaryoda exact ve reviewed modları beklenen sonuçları verdi.

### Modlar ve değerlendirme sınırı

Exact modunda beceri kimlikleri karşılaştırıldı. Hybrid modunda metin benzerliği ve hizmet koşulları birlikte değerlendirildi. Reviewed modunda yalnızca güncel ilanlarla eşleşen onaylı önerilerin görünmesi beklendi. Admin kararının kaydı ayrı bir testte taklit edildi. Reviewed senaryosunda onay kaydı test veritabanına doğrudan eklendi.

Kaynaklar, backend/tests dizinindeki test_semantic_matching.py, test_match_candidates.py, test_match_review.py ve test_match_scenarios.py dosyalarıdır. Otomatik test sayıları, sonraki sayfadaki sentetik deneyden bağımsızdır.

## AI Matching Testing

45 puan eşiği    •    2 deney, 500 aday çift, 73 uygun takas

İki deneyde ayrı ayrı 100 sentetik kullanıcı ve 200 ilan kullanıldı. Her kullanıcı bir hizmet sundu ve bir hizmet aradı. Her deneyde 10 grupta beşer karşılıklı çift oluşturuldu. Grup başına 5 × 5 olası eşleşme ile 250 aday değerlendirildi. Uygun çiftler puanlamadan önce iki tarafın ihtiyaçları ve hizmet şartları esas alınarak belirlendi.

### Deney sonuçları

| Ölçüm | Deney 1 | Deney 2 | Toplam |
| --- | --- | --- | --- |
| Aday çift | 250 | 250 | 500 |
| Uygun takas | 35 | 38 | 73 |
| Onaya hazır çift | 25 | 30 | 55 |
| Onaya hazır uygun çift | 24 | 30 | 54 |
| Adminin inceleyeceği kart | 64 | 103 | 167 |
| Adminin göreceği uygun çift | 29 | 36 | 65 |

### Başarı ölçütleri

| Ölçüt | Hesap | Sonuç |
| --- | --- | --- |
| Motorun recall değeri | 54 uygun hazır çift / 73 uygun çift | %74,0 |
| Öneri kesinliği (precision) | 54 uygun hazır çift / 55 hazır çift | %98,2 |
| Admin incelemesinde recall | 65 uygun kart / 73 uygun çift | %89,0 |
| Adminin inceleyeceği pay | 167 kart / 500 aday | %33,4 |

### 45 puan eşiğinin seçimi

Her iki yön ve ortak puan için eşik 50 iken 52 uygun takas onaya hazırdı. Eşik 45’e indiğinde bu sayı 54’e çıktı. Adminin göreceği uygun çift sayısı 65’te kaldı. 45 puanda bir yanlış öneri oluştu. İki ihtiyaç ilanında da yalnızca “Nasıl olur acaba” yazıyordu.

Uzmanlık farkı dışında engeli bulunmayan, her yönü en az 45 ve ortak puanı en az 60 olan çiftler kalite kontrolüne alınır. Kalan düşük puanlı ve işaretli grupların her birinden yaklaşık %10 örneklenir. Adminin gördüğü 65 uygun çiftin 11’i kalite kontrolündeydi. Bu kartlara verilen olumlu kararlar kullanıcıya öneri olarak yansımaz.

### Sınırlamalar

Adminin önüne gelmeyen 8 uygun takasta iki yönde de uzmanlık farkı işaretlendi. Deneyler yerel modelle bellekteki adaylar üzerinden tekrarlandı. Aynı örnekler eşik seçiminde de kullanıldığı için sonuçlar canlı kullanıma genellenemez. Admin kartı sayısı, gerçek inceleme süresini veya tamamlanan takas sayısını ölçmez.
