import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../common";
import { publicWorks, publishedReviews } from "../services/profileService";

export function Gallery({ p, works = publicWorks(p) }) {
  const { setDialog } = useApp(),
    [more, set] = useState(false);
  if (!works.length)
    return <p className="paper pad">Henüz portföy çalışması eklenmedi.</p>;
  return (
    <section className="stack">
      <h2>{p.name.split(" ")[0]}’in çalışmalarından.</h2>
      <div className="grid">
        {works.slice(0, more ? works.length : 3).map((work) => (
          <button
            className="paper category"
            key={work.id ?? work.title}
            onClick={() =>
              setDialog({
                title: work.title,
                body: (
                  <>
                    {work.image && <img src={work.image} alt={work.title} />}
                    <p>{work.description}</p>
                  </>
                ),
              })
            }
          >
            {work.image && <img src={work.image} alt="" loading="lazy" width={480} height={320} />}
            <div>
              {work.title}
              <small>{work.description}</small>
              {work.service && <small>İlgili hizmet · {work.service}</small>}
            </div>
          </button>
        ))}
      </div>
      {works.length > 3 && (
        <button className="link" onClick={() => set(!more)}>
          {more ? "Daha az göster" : "Daha fazla çalışma göster"}
        </button>
      )}
    </section>
  );
}
export function Reviews({ p, rows = publishedReviews(p), average = p.rating, exchange }) {
  const [count, set] = useState(2),
    [sort, order] = useState("En yeni");
  const focused = exchange && /^[1-9]\d*$/.test(exchange);
  const target = useRef(null);
  useEffect(() => {
    if (focused) target.current?.scrollIntoView({ block: "center" });
  }, [focused, exchange]);
  const reviews = focused ? rows.filter(row => String(row.exchange_id) === exchange) : [...rows];
  const allReviews = <a className="link" href="#/profil/ben?tab=3">Tüm değerlendirmeler</a>;
  if (focused && !reviews.length)
    return <section ref={target} className="paper pad stack">
      <h2>Değerlendirme henüz görünmüyor</h2>
      <p>Yorumlar iki taraf da değerlendirme yaptığında yayımlanır.</p>
      <a className="link" href={`#/takaslar/${exchange}`}>Takasa git ve değerlendir</a>
      {allReviews}
    </section>;
  if (!reviews.length)
    return <p className="paper pad">Henüz yayımlanmış değerlendirme yok.</p>;
  if (sort === "En eski") reviews.reverse();
  if (sort === "En yüksek puan") reviews.sort((a, b) => b.rating - a.rating);
  return (
    <section ref={target} className="paper pad stack">
      <h2>{focused ? "Takas değerlendirmen" : "Takas arkadaşları ne diyor?"}</h2>
      {focused ? allReviews : <div className="row between">
        <b>
          ★ {average}/5 · {reviews.length} değerlendirme
        </b>
        <select
          aria-label="Yorum sıralaması"
          onChange={(e) => order(e.target.value)}
        >
          {["En yeni", "En eski", "En yüksek puan"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>}
      {reviews.slice(0, count).map((r) => (
        <article className="review" key={r.id}>
          <b>
            {r.author} ·{" "}
            <span aria-label={r.rating + " yıldız"}>
              {"★".repeat(r.rating)}
            </span>
          </b>
          <small>{r.date}</small>
          <p>{r.text}</p>
          {r.exchange && <small>Tamamlanan takas · {r.exchange}</small>}
        </article>
      ))}
      {count < reviews.length && (
        <button className="link" onClick={() => set(count + 2)}>
          Daha fazla yorum göster
        </button>
      )}
    </section>
  );
}
