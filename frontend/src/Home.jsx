import React, { useRef } from "react";
import {
  ArrowRight,
  ArrowDown,
  ArrowUpRight,
  UserRoundPlus,
  Search,
  Repeat2,
  Handshake,
  ArrowLeftRight,
  X,
} from "lucide-react";
import { photo, categories, covers, people } from "./data";
import { Avatar, useApp } from "./common";
import HeroVideo from "./components/HeroVideo";
const steps = [
  [
    "Profilini oluştur.",
    "Paylaşabileceğin yetenekleri ve ihtiyaçlarını yaz.",
    UserRoundPlus,
  ],
  ["Eşleşmeni bul.", "Sana uygun kişileri keşfet.", Search],
  [
    "Takasını başlat.",
    "Bir teklif gönder ve ayrıntıları birlikte belirleyin.",
    Repeat2,
  ],
  ["Birlikte tamamla.", "Takasınızı onaylayıp deneyimini paylaş.", Handshake],
];

export default function Home() {
  const { member, profile, hidden, hide } = useApp();
  const howItWorks = useRef(null);
  function showSteps() {
    const section = howItWorks.current;
    section.focus({ preventScroll: true });
    section.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  }
  const incomplete = !(
    profile.offered.some((item) => item.active !== false) &&
    profile.wanted.some((item) => item.active !== false) &&
    profile.city
  );
  return (
    <>
      <section className="hero soft-blue">
        <HeroVideo src="/hero.mp4" />
        <div>
          <span className="badge">
            Birlikte daha güzel!
          </span>
          <h1>
            Herkesin paylaşacak <br />
            bir <em>yeteneği</em> var.
          </h1>
          <p>
            Yeteneğini paylaş, karşılığında hep öğrenmek istediğin o beceriyi kazan!
          </p>
          <div className="row">
            {member ? (
              <a className="btn" href="#/basla">Profilimi düzenle <ArrowRight /></a>
            ) : (
              <button className="btn" onClick={showSteps}>
                Nasıl çalışır? <ArrowDown aria-hidden="true" />
              </button>
            )}
            <a className="btn outline" href="#/kesfet">
              Hizmetleri keşfet
            </a>
          </div>
        </div>
      </section>
      {member && incomplete && !hidden && (
        <div className="paper reminder row between">
          <a href="#/basla">Profilini tamamla ve takas arkadaşlarını bul →</a>
          <button
            className="icon"
            aria-label="Hatırlatmayı kapat"
            onClick={hide}
          >
            <X />
          </button>
        </div>
      )}
      <section className="block">
        <div className="row between">
          <h2>Yetenekleri keşfet.</h2>
          <a className="link" href="#/kesfet">
            Tüm kategorileri keşfet <ArrowRight />
          </a>
        </div>
        <div className="categories">
          {categories.map((c, i) => (
            <a key={c} className="paper category" href={"#/kesfet?cat=" + i}>
              <img src={photo(covers[i])} alt="" width={480} height={320} loading="lazy" />
              <div className="row between">
                {c}
                <ArrowUpRight />
              </div>
            </a>
          ))}
        </div>
      </section>
      <section className="block two paper pad how-it-works" ref={howItWorks} tabIndex={-1}
        aria-labelledby="how-it-works-title">
        <img
          loading="lazy"
          className="fill"
          src={photo(7)}
          alt="Birlikte öğrenen topluluk"
        />
        <div className="stack pad">
          <h2 id="how-it-works-title">Takas yapmak çok kolay!</h2>
          {steps.map(([t, d, I], i) => (
            <div className="step" key={t}>
              <span className={i % 2 ? "pale-blue" : "soft-blue"}>
                <I />
              </span>
              <div>
                <h3>{t}</h3>
                {d}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="block soft-blue center pad round">
        <h2>Yetenekleriniz birbirini tamamlasın.</h2>
        <div className="row pair">
          {people.slice(0, 2).map((p, i) => (
            <React.Fragment key={i}>
              {i === 1 && (
                <div className="stack">
                  <ArrowLeftRight />
                </div>
              )}
              <article className="paper pad stack">
                <Avatar p={p} />
                <h3>{p.name}</h3>
                <span className="soft-blue">Sunuyor · {p.title}</span>
                <span className="pale-blue">Arıyor · {p.wants[0]}</span>
              </article>
            </React.Fragment>
          ))}
        </div>
        <a className="btn" href="#/eslesmeler">
          Eşleşmelerini keşfet <ArrowRight />
        </a>
      </section>
    </>
  );
}
