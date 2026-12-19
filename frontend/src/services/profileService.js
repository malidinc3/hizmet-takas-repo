import { people, categories, photo } from "../data";

const workTitles = [
  "İlk taslak",
  "Renk çalışması",
  "Dijital seri",
  "Yeni fikirler",
  "Atölye",
  "Son dokunuşlar",
];
const comments = [
  "Süreci birlikte planladık. Sonuç çok içime sindi.",
  "Sorularıma sabırla cevap verdi.",
  "Keyifli bir deneyimdi.",
  "Detayları çok güzel anlattı.",
  "Zamanında tamamladık.",
  "Yeni şeyler öğrendim.",
  "İletişimi çok iyiydi.",
  "Tekrar takas yapmak isterim.",
  "Harika bir iş çıkardı.",
  "Çok teşekkür ederim.",
];

export function publicWorks(p) {
  if (p.remote) return [];
  return workTitles.map((title, i) => ({
    title,
    image: photo([20, 19, 21, 2, 10, 6][i]),
    description: "Örnek çalışma " + (i + 1),
    service: p.offers[i % p.offers.length],
  }));
}

export function publishedReviews(p) {
  const rows =
    p.reviews ??
    comments.map((text, i) => ({
      id: i,
      text,
      published: true,
      rating: i < Math.round((5 - p.rating) * 10) ? 4 : 5,
      author: people[(p.id + i + 1) % people.length].name,
      date: 30 - i + " Kasım 2026",
      exchange: p.title + " ⇄ " + p.wants[0],
    }));
  return rows.filter((r) => r.published === true);
}

function listing(person, title, index, wanted) {
  const source = people.find((p) => p.title === title);
  return {
    title,
    category: categories[source.cat],
    cat: source.cat,
    cover: source.cover,
    description: wanted
      ? title +
        " konusunda destek arıyorum. Birlikte nasıl ilerleyebileceğimizi konuşabiliriz."
      : source.description,
    level: wanted ? "Orta" : person.level,
    mode: person.mode,
    priority: wanted ? (index ? "Normal" : "Yüksek") : undefined,
  };
}

export function getService(person, index) {
  const title = person.offers[index];
  return title ? { ...person, ...listing(person, title, index, false) } : null;
}

export function profileContent(p, own) {
  const active = (item) => item.active !== false;
  const offers =
    own || p.remote
      ? p.offered.filter(active)
      : p.offers.map((title, i) => listing(p, title, i, false));
  const needs =
    own || p.remote
      ? p.wanted.filter(active)
      : p.wants.map((title, i) => listing(p, title, i, true));
  const works = own ? (p.portfolio ?? []) : publicWorks(p);
  const reviews = publishedReviews(own ? { reviews: p.reviews ?? [] } : p);
  return { offers, needs, works, reviews };
}
