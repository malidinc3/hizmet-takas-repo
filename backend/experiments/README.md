# Eşleşme deneyleri

Backend dizininde `python -m experiments.title_probe` komutu sekiz sentetik isteğin her biri için uygun ve yanıltıcı başlıkların kosinüs benzerliğini sırayla gösterir. Bu deney beceri kimliği filtresini, açıklamaları ve ters yönü dışarıda bırakır. Sonuçlar canlı eşleşme başarısını ölçmez.

## PostgreSQL ile salt okunur önizleme

Backend dizininde deney bağımlılıkları ve matching-model kurulu sanal ortamda `python -m experiments.preview_db` çalıştırın. Ortamdaki DATABASE_URL önceliklidir, tanımlanmadığında backend/.env kullanılır. Yalnızca toplu sayılar yazdırılır. Gerçek ilanlar HTML dosyasına aktarılmaz.

Sorgu aktif kullanıcıların arşivlenmemiş ilanlarını etkin becerilerin kimlikleriyle karşılıklı eşleştirir. Her iki tarafın da sunduğu ve aradığı hizmet olmalıdır. Her teklif çifti tek yönde okunur. Farklı istekler varsa önce inceleme önceliği, sonra harmonik puan dikkate alınarak bir kart tutulur. Yüz yüze buluşmada şehir ve teslim biçimi kontrol edilir. Bu alanlar kullanıcıdan alınmadıysa veritabanındaki varsayılan değerler yanıltıcı olabilir.

İlk 100 kombinasyon taranır. limited=True daha fazla kayıt bulunduğunu belirtir. Bu durumda sonuç tüm sistemin sayısı veya en iyi 100 eşleşmesi değildir. Havuz globaldir, kullanıcıya özel /matches yanıtı değildir. Puanlar 0–100 ölçeğindedir. API entegrasyonunda 0–1 ölçeğine dönüşüm gerekir.

Salt okunur PostgreSQL testini açmak için PowerShell'de backend dizininde `$env:MATCH_PREVIEW_SQL_TEST='1'` ardından `python -m pytest tests/test_match_candidates.py` çalıştırın. Test yalnızca sorgu süresince var olan sentetik satırlar kullanır.

## Admin inceleme demosu

Backend dizininde sanal ortamı etkinleştirin. Aşağıda belirtilen matching-model ile `python experiments/review.py` çalıştırın. Üretilen `experiments/review.html` dosyasını tarayıcıda açın. Bu dosya Git'e eklenmez.

Öncelikli adaylar, iki yönde en az 50 ve harmonik ortalamada en az 60 alan, açık çelişki saptanmayan takaslardır. Günlük listeye ayrıca düşük puanlı ve çelişkili grupların her birinden ayrı ayrı %10 örnek eklenir. Her grupta sayı yukarı yuvarlanır. Örnekleme tekrarlanabilir. Deneyde 80 karttan 45'i günlük listede, 35'i diğer adaylarda. Bunlar iş yükü için kart sayılarıdır. Gerçek inceleme süresi ölçülmedi.

A onaylar, R reddeder, E erteler. Ertelenenler ayrı sekmede bekler. Geri al son işlemi kaldırır. Görüntülenen süre, kaydedilen kararlar için kartın açılmasıyla karar arasındaki sürelerin toplamıdır ve bekleme süresini içerebilir. JSON çıktısı sentetik kartları ve karar geçmişini içerir. Tarayıcı dosya depolamasına izin vermiyorsa kapatmadan önce indirin.

Gerçek kullanıcıya öneri iletilmez. Canlı uygulamadaki alıcı kabulü ve katılımcı tamamlanma onayları korunur. Admin yetkisi veya sunucuya kalıcı karar kaydı eklenmedi. Veritabanındaki match_feedback yalnızca dismissed kabul ettiği için admin kararları burada saklanmaz.

## Hibrit eşleşme

Backend dizininde sanal ortamı etkinleştirip aşağıdaki komutları çalıştırın. Standart deney için yalnızca aşağıdaki matching-model ağırlıkları gerekir.

```sh
python experiments/benchmark.py holdout.txt verification.txt constraints.txt blind.txt
python experiments/benchmark.py --regression
python -m pytest -q experiments/test_hybrid.py
```

Her satırda başlık, istek, uygun teklif ve yanıltıcı teklif bulunur. İki aday da yedi satır ilerideki aynı uygun ters teklifle değerlendirilir. Her yön en az 50, harmonik ortalama en az 60 olmalıdır. Türkçe kurallar açık çelişkileri iki yönde de kontrol eder. İlk metin ayrıştırması karar vermediğinde aynı başlıklı en az üç kelimelik teklifin tam metin puanı kullanılabilir. NLI ile ek eleme için --nli seçeneği vardır. Geliştirme örneklerinde çok sayıda doğru öneriyi elediği için varsayılan olarak kapalıdır.

| Sentetik grup | Uygun kabul | Hatalı kabul | Kaçırılan uygun | Uygunsuz elenen |
|---|---:|---:|---:|---:|
| Geliştirme (holdout, verification, constraints) | 72 | 0 | 0 | 72 |
| Yeni ifadeler (blind) | 40 | 0 | 0 | 40 |
| Önceki şablonlar (regression) | 307 | 0 | 3 | 300 |

Regresyon grubundaki 100 eksik teklif ayrıca bekletildi. İsabet ve yakalama hesabına dahil edilmedi. Yeni ifadelerde ilk denemede de 40 doğru kabul ve 40 doğru ret görüldü. Sonraki kural güncellemelerinde bu grup tekrar çalıştırıldı. Tüm metinler sentetiktir ve bilinen koşulları sınar. Serbest anlatımda farklı kelimeler, çoklu miktarlar, eksik koşullar ve olumsuzluğun kapsamı hataya yol açabilir. Bu sonuçlar gerçek kullanıcı başarısını göstermez. Hibrit API ve PostgreSQL önizlemesi aynı servis kodunu kullanır.

## İkinci model deneyi

Backend sanal ortamında numpy, tokenizers ve onnxruntime kullanılır. Aşağıdaki model klasörleri sanal ortam kökünde bulunur. Her klasöre ilgili modelin tokenizer.json dosyası ile belirtilen ONNX dosyasını alt dizinsiz yerleştirin. Ağırlıklar Git'e eklenmez.

| Klasör | Hugging Face modeli | Dosya |
|---|---|---|
| matching-model | Xenova/paraphrase-multilingual-MiniLM-L12-v2 | onnx/model_quantized.onnx |
| reranker | [cross-encoder/mmarco-mMiniLMv2-L12-H384-v1](https://huggingface.co/cross-encoder/mmarco-mMiniLMv2-L12-H384-v1/tree/1427fd652930e4ba29e8149678df786c240d8825) | onnx/model_quint8_avx2.onnx |
| nli | [MoritzLaurer/mDeBERTa-v3-base-mnli-xnli](https://huggingface.co/MoritzLaurer/mDeBERTa-v3-base-mnli-xnli/tree/8adb042d524ecd5c26d3e3ba0e3fbcf7e2d0864c) | onnx/model_quantized.onnx |

Backend dizininde etkin sanal ortamla çalıştırın.

```sh
python experiments/rerank.py
python experiments/rerank.py --nli
```

İlk aşama her yönde en az 50 ve harmonik ortalamada en az 60 ister. İkinci aşama iki yönün düşük puanını kullanır. NLI puanı destek ve çelişki logitlerinin farkıdır. Model başına eşik holdout.txt üzerinde doğru karar sayısını en yükseğe çıkaracak biçimde seçilir. Eşitlikte daha az yanlış kabul tercih edilir.

verification.txt içinde her isteğin bir uygun ve bir yanıltıcı teklifi var. İki aday için de ters yön aynı uygun tekliftir. Sıralama yalnızca ileri yönde, kabul ise iki yönde ölçülür. Veriler sentetiktir. Yeni model ayarları için bu sonuçlara bakıldıysa bağımsız doğrulamada yeni örnekler kullanın.
