import { normalize } from "./data.js";

const OTHER = 9;
const WELLNESS = 12;

// IDs 0–8 also appear in Home links. Keep 9 for existing API-only links.
function group(id, name, titles) {
  return { id, name, titles };
}

const groups = [
  group(0, "Eğitim", [
    "Matematik Özel Ders",
    "Fizik Özel Ders",
    "Kimya Özel Ders",
    "Biyoloji Özel Ders",
    "Türkçe Özel Ders",
    "İlkokul Ders Desteği",
    "LGS Hazırlık",
    "YKS Hazırlık",
    "Üniversite Ders Desteği",
    "Sınav Koçluğu",
    "Eğitim Danışmanlığı",
    "Ödev Desteği",
    "Okuma Yazma Eğitimi",
    "Yazılım Eğitimi",
    "Bilgisayar Eğitimi",
  ]),
  group(1, "Tasarım", [
    "Grafik Tasarım",
    "Logo Tasarımı",
    "Sosyal Medya Tasarımı",
    "Afiş Tasarımı",
    "Broşür Tasarımı",
    "Kartvizit Tasarımı",
    "Sunum Tasarımı",
    "UI/UX Tasarımı",
    "Web Arayüz Tasarımı",
    "İllüstrasyon",
    "Dijital Çizim",
    "Karakter Tasarımı",
    "3D Modelleme",
    "İç Mekân Tasarımı",
    "Marka Kimliği Tasarımı",
  ]),
  group(2, "Teknoloji", [
    "Web Sitesi Geliştirme",
    "Mobil Uygulama Geliştirme",
    "Frontend Geliştirme",
    "Backend Geliştirme",
    "Python Programlama",
    "JavaScript Programlama",
    "React Geliştirme",
    "WordPress Kurulumu",
    "Veritabanı Yönetimi",
    "Yapay Zekâ Uygulamaları",
    "Otomasyon Geliştirme",
    "Bilgisayar Teknik Destek",
    "Yazılım Hata Çözümü",
    "Excel Otomasyonu",
    "API Geliştirme",
    "Kodlama Atölyesi",
  ]),
  group(3, "Yabancı Dil", [
    "İngilizce Konuşma Pratiği",
    "İngilizce Özel Ders",
    "Almanca Özel Ders",
    "Fransızca Özel Ders",
    "İspanyolca Özel Ders",
    "İtalyanca Özel Ders",
    "Japonca Özel Ders",
    "Korece Özel Ders",
    "Arapça Özel Ders",
    "Rusça Özel Ders",
    "IELTS Hazırlık",
    "TOEFL Hazırlık",
    "Yabancı Dil Çevirisi",
    "Akademik Metin Çevirisi",
    "Fransızca Konuşma Pratiği",
  ]),
  group(4, "Müzik ve Sanat", [
    "Gitar Eğitimi",
    "Piyano Eğitimi",
    "Keman Eğitimi",
    "Şan Eğitimi",
    "Bateri Eğitimi",
    "Resim Eğitimi",
    "Karakalem Çizim",
    "Dijital Sanat",
    "Müzik Prodüksiyonu",
    "Ses Düzenleme",
    "Beste Yapımı",
    "Seramik Eğitimi",
    "Dans Eğitimi",
    "Tiyatro Eğitimi",
  ]),
  group(5, "Günlük Yaşam", [
    "Yemek Yapma Eğitimi",
    "Ev Düzenleme",
    "Bitki Bakımı",
    "Bahçe Düzenleme",
    "Dikiş Eğitimi",
    "Örgü Eğitimi",
    "Kişisel Organizasyon",
    "Zaman Yönetimi",
    "Evcil Hayvan Bakımı",
    "Evcil Hayvan Eğitimi",
    "Pratik Mutfak Eğitimi",
    "Hobi Atölyeleri",
    "Kıyafet Onarımı",
    "Dekorasyon Desteği",
    "Makarna Atölyesi",
  ]),
  group(6, "Fotoğraf ve Video", [
    "Portre Fotoğrafçılığı",
    "Ürün Fotoğrafçılığı",
    "Etkinlik Fotoğrafçılığı",
    "Fotoğraf Düzenleme",
    "Photoshop Eğitimi",
    "Lightroom Eğitimi",
    "Video Montaj",
    "Video Düzenleme",
    "Reels Video Hazırlama",
    "YouTube Video Düzenleme",
    "Kamera Kullanımı Eğitimi",
    "Kısa Film Çekimi",
    "Renk Düzenleme",
    "Animasyon Hazırlama",
    "Fotoğrafçılık",
    "Dış Çekim Fotoğraf",
    "Doğum Günü Fotoğrafçısı",
    "Drone Çekimi",
    "Düğün Fotoğrafçısı",
    "Düğün Video Çekimi",
    "Nişan Fotoğrafçısı",
    "Sosyal Medya İçin Fotoğraf Çekimi",
    "Sosyal Medya Video Çekimi",
    "Tanıtım Filmi Çekimi",
    "Video Çekimi",
  ]),
  group(7, "Sosyal Etkinlikler", [
    "Etkinlik Planlama",
    "Organizasyon Desteği",
    "Atölye Düzenleme",
    "Konuşma Kulüpleri",
    "Kitap Kulübü",
    "Oyun Etkinlikleri",
    "Şehir Gezisi Rehberliği",
    "Kültürel Etkinlikler",
    "Topluluk Yönetimi",
    "Sosyal Medya Topluluk Yönetimi",
    "Doğa Yürüyüşü",
  ]),
  group(8, "Oto ve Araç", [
    "Araç Bakım",
    "Araç Folyo Kaplama",
    "Araç PPF Kaplama",
    "Balata Değişimi",
    "Boyasız Göçük Düzeltme",
    "Cam Filmi",
    "Detaylı Araç Temizliği",
    "Lastik Değişimi",
    "Lokal Boya",
    "Motor Contası Değişimi",
    "Motor Rektifiye",
    "Motor Yağ Değişimi",
    "Motosiklet Tamiri",
    "Oto Bakım",
    "Oto Boya",
    "Oto Cam Filmi",
    "Oto Ekspertiz",
    "Oto Elektrik",
    "Oto Kaporta Boya",
    "Oto Klima Gazı Dolumu",
    "Oto Kuaför",
    "Oto Lastik",
    "Oto Servis",
    "Oto Tamir",
    "Pasta Cila",
    "PPF Kaplama",
    "Tampon Boyama",
    "Tampon Tamiri",
    "Triger Seti Değişimi",
  ]),
  group(10, "Güzellik", [
    "Dövme Tattoo",
    "Epilasyon",
    "Erkek Epilasyon",
    "Gelin Saç Makyaj",
    "Kuaför",
    "Makyaj Masası Montajı",
    "Masaj",
    "Masaj (Erkek İçin)",
    "Mikro Kaynak",
    "Nişan Saç Makyaj",
    "Protez Tırnak Yapımı",
    "Saç ve Makyaj",
  ]),
  group(11, "Evcil Hayvanlar", [
    "Evde Kedi Bakımı",
    "Evde Köpek Bakımı",
    "Kedi Bakımı",
    "Kedi Kısırlaştırma",
    "Kedi Kuaförü",
    "Kedi Oteli",
    "Kedi Tıraşı",
    "Köpek Eğitimi",
    "Köpek Gezdirme",
    "Köpek Kuaförü",
    "Köpek Makas Tıraşı",
    "Köpek Oteli",
    "Köpek Pansiyonu",
    "Köpek Tuvalet Eğitimi",
  ]),
  group(WELLNESS, "Sağlıklı Yaşam", [
    "Aile Terapisi",
    "Çift Terapisi",
    "Çocuk Psikoloğu",
    "Dil ve Konuşma Terapisi",
    "EMDR Terapisi",
    "Ergen Psikoloğu",
    "Evde Fizik Tedavi",
    "Evde Hemşire",
    "Manuel Terapi",
    "Moxo Testi",
    "Online Bilişsel Davranışçı Terapi",
    "Online Çift Terapisi",
    "Online Çocuk Psikoloğu",
    "Online Dil ve Konuşma Terapisi",
    "Online Diyetisyen",
    "Online Ergen Psikoloğu",
    "Online Yaşam Koçu",
    "Online Yeme Bozukluğu Psikoloğu",
    "Oyun Ablası",
    "Oyun Terapisi",
    "Pedagog",
    "Personal Trainer",
    "Pilates Dersi",
    "Psikolog",
  ]),
  group(OTHER, "Diğer", [
    "Arsa Drone Çekimi",
    "Bakıcı",
    "Berjer Kaplama",
    "Cam Ofis Bölme",
    "Çocuk Bakımı",
    "Çocuk Bakımı ve Ev Yardımcısı",
    "Ev Yardımcısı",
    "Gömme Rezervuar İç Takımı Değişimi",
    "Karavan Kiralama",
    "Karot Kesim",
    "Kitap Bastırmak",
    "Konut Değerleme",
    "Mutfak Dolabı Folyo Kaplama",
    "Online Mat Pilates",
    "Otopark Bariyeri",
    "Oyun Ablası",
    "PVC Duvar Paneli",
    "Terzi",
    "TUS Koçu",
    "Yabancı Çalışma İzni",
  ]),
];

const aliases = {
  "Web Sitesi Geliştirme": ["Web geliştirme"],
  "Python Programlama": ["Python dersi"],
  "Matematik Özel Ders": ["Matematik dersi"],
  "Fizik Özel Ders": ["Fizik dersi"],
  "Gitar Eğitimi": ["Gitar dersi"],
  "Piyano Eğitimi": ["Piyano dersi"],
  İllüstrasyon: ["Dijital illüstrasyon"],
  "Portre Fotoğrafçılığı": ["Portre çekimi"],
  "Fransızca Konuşma Pratiği": ["Fransızca pratiği"],
  "İngilizce Özel Ders": ["English lessons"],
  "Web Arayüz Tasarımı": ["Web design"],
  Fotoğrafçılık: ["Photography", "Fotoğrafçı"],
  "Ürün Fotoğrafçılığı": ["Ürün Fotoğraf Çekimi"],
  "Video Montaj": ["Video Kurgu"],
  "Video Düzenleme": ["Video Editörü"],
};

export function buildCatalog(skills = [], approvedCategories = []) {
  const byName = new Map();
  const bySkill = new Map();
  const services = [];

  function register(name, id) {
    const key = normalize(name);
    const existing = byName.get(key);
    if (existing) return existing;

    const slug = key.replaceAll(/[^a-z0-9çğöşü]+/g, "-").replace(/^-|-$/g, "");
    const service = {
      id: id ?? slug,
      slug: slug || id,
      name,
      aliases: Object.hasOwn(aliases, name) ? aliases[name] : [],
      categoryIds: [],
    };
    services.push(service);
    for (const title of [name, ...service.aliases]) {
      byName.set(normalize(title), service);
    }
    return service;
  }

  const categories = groups.map(({ id, name, titles }) => {
    const members = new Set();
    for (const title of titles) {
      // Preserve published URLs for the original nine categories.
      const legacyId =
        id < OTHER
          ? id + "-" + normalize(title).replaceAll(/[^a-z0-9çğöşü]+/g, "-")
          : undefined;
      const service = register(title, legacyId);
      if (members.has(service)) continue;
      members.add(service);
      service.categoryIds.push(id);
      if (id === WELLNESS) service.credentialType = null;
    }
    return { id, name, services: [...members] };
  });
  const other = categories.find((c) => c.id === OTHER);
  const byCategory = new Map(approvedCategories.map((entry) => {
    let category = categories.find((item) => normalize(item.name) === normalize(entry.name));
    if (!category) {
      category = { id: 1000000 + entry.id, name: entry.name, services: [] };
      categories.push(category);
    }
    category.backendIds = [...(category.backendIds ?? []), entry.id];
    return [entry.id, category];
  }));
  for (const skill of skills) {
    const service = register(skill.name, "api-" + skill.id);
    const category = byCategory.get(skill.category_id) || (!service.categoryIds.length ? other : null);
    if (category && !service.categoryIds.includes(category.id)) {
      service.categoryIds.push(category.id);
      category.services.push(service);
    }
    bySkill.set(skill.id, service);
  }
  return {
    categories,
    services,
    findByName: (name) => byName.get(normalize(name)),
    serviceFor(p) {
      if (p.skill_id != null) return bySkill.get(p.skill_id);
      const service = byName.get(normalize(p.title));
      return service?.categoryIds.includes(p.cat) ? service : undefined;
    },
  };
}
