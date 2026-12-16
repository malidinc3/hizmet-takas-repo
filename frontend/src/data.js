export const photo = (n) => "/photos/p" + n + ".jpg";
export const categories = [
  "Eğitim",
  "Tasarım",
  "Teknoloji",
  "Yabancı dil",
  "Müzik ve sanat",
  "Günlük yaşam",
  "Fotoğraf",
  "Sosyal etkinlik",
];
export const covers = [3, 2, 0, 1, 4, 5, 6, 7];
export const cities = {
  İzmir: ["Karşıyaka", "Bornova", "Konak"],
  İstanbul: ["Kadıköy", "Beşiktaş", "Üsküdar"],
  Ankara: ["Çankaya", "Yenimahalle"],
  Bursa: ["Nilüfer", "Osmangazi"],
};
export const modes = ["Çevrim içi", "Yüz yüze", "Her ikisi de"],
  levels = ["Başlangıç", "Orta", "İleri"];
export const skills = [
  "Logo tasarımı",
  "İngilizce konuşma pratiği",
  "Gitar dersi",
  "Web geliştirme",
  "Ürün fotoğrafçılığı",
  "Matematik dersi",
  "Makarna atölyesi",
  "Doğa yürüyüşü",
  "Dijital illüstrasyon",
  "Python dersi",
  "Fransızca pratiği",
  "Portre çekimi",
  "Piyano dersi",
  "Fizik dersi",
  "Sunum tasarımı",
  "Kodlama atölyesi",
];
const groups = [1, 3, 4, 2, 6, 0, 5, 7, 1, 2, 3, 6, 4, 0, 1, 2];
const names = [
  "Elif Yılmaz",
  "Can Aksoy",
  "Duru Kaya",
  "Emre Aydın",
  "Ece Deniz",
  "Arda Yalçın",
  "İpek Öz",
  "Mert Gün",
  "Selin Acar",
  "Deniz Aslan",
  "Ada Şen",
  "Ege Polat",
  "İrem Bay",
  "Bora Can",
  "Nil Su",
  "Kerem Kurt",
];
export const people = names.map((name, id) => {
  const city = Object.keys(cities)[id % 4],
    cat = groups[id],
    title = skills[id];
  return {
    id,
    name,
    city,
    district: cities[city][Math.floor(id / 4) % 2],
    image: id === 0 ? "/photos/0.jpg" : id < 8 ? photo(id + 11) : "",
    title,
    cat,
    cover: photo(covers[cat]),
    level: levels[(id + 2) % 3],
    mode: modes[id % 3],
    rating: id === 0 ? 4.9 : +(5 - (id % 11) / 10).toFixed(1),
    swaps: 12 + ((id * 3) % 19),
    bio:
      id === 0
        ? "İzmir’de yaşayan bir grafik tasarımcıyım. Markalar için sade ve renkli kimlikler tasarlıyorum. İngilizce pratiği yapmak ve gitar çalmayı öğrenmek istiyorum."
        : categories[cat] +
          " alanındaki deneyimlerimi paylaşmayı ve yeni insanlarla tanışmayı seviyorum.",
    description:
      id === 0
        ? "Markanın hikâyesini yansıtan özgün bir logo tasarlayalım."
        : "Birlikte çalışarak " +
          title.toLocaleLowerCase("tr") +
          " konusunda ilk adımı atalım.",
    offers:
      id === 0 ? [title, "Dijital illüstrasyon", "Sunum tasarımı"] : [title],
    wants:
      id === 0
        ? skills.slice(1, 5)
        : [
            skills[id % 2 ? id - 1 : id + 1],
            skills[(id + 3) % 16],
            skills[(id + 6) % 16],
          ],
  };
});
export const emptyProfile = {
  name: "",
  bio: "",
  city: "",
  district: "",
  image: "",
  offered: [],
  wanted: [],
};
export const normalize = (s) =>
  s.toLocaleLowerCase("tr").replaceAll("ı", "i").trim();
export function go(route) {
  location.hash = route;
}
export const locationText = (p) =>
  [p.city, p.district].filter(Boolean).join(", ");
// Illustrative UI fixtures, not model outputs or research data.
export const matchSamples = [
  96, 91, 87, 82, 94, 85, 88, 93, 89, 86, 90, 84, 95, 92, 81, 83,
].map((score, id) => ({
  score,
  reason: [
    "Karşılıklı aradığınız hizmetler, sunduğunuz hizmetlerle aynı adı taşıyor. İkiniz de çevrim içi çalışabiliyorsunuz.",
    "Karşılıklı hizmet adları eşleşiyor. Aynı ildesiniz ve iki hizmet için de yüz yüze görüşme seçeneğiniz var.",
    "İki hizmetin adı da karşı tarafın ihtiyaç listesinde yer alıyor. Bu kişi hem çevrim içi hem yüz yüze çalışabildiği için tercihleriniz uyumlu.",
  ][modes.indexOf(people[id].mode)],
}));
const exampleItem = (index) => ({ title: skills[index], mode: modes[2] });
export const sampleProfile = {
  city: "İstanbul",
  offered: [1, 0, 3].map(exampleItem),
  wanted: [0, 1, 2].map(exampleItem),
};
