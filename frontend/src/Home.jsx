import React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  UserRoundPlus,
  Search,
  Repeat2,
  Handshake,
  Sparkles,
  Pause,
  Play,
  ArrowLeftRight,
  X,
} from "lucide-react";
import { photo, categories, covers, people } from "./data";
import { Avatar, PersonCard, useApp } from "./common";
import { apiBase } from "./services/api";
import { fetchSkills, useApiData, searchCommunity } from "./services/community";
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
function HeroVideo() {
  const video = React.useRef(null);
  const [playing, setPlaying] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  if (failed) return null;
  return (
    <>
      <video
        ref={video}
        src="/hero.mp4"
        aria-hidden="true"
        autoPlay={
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        }
        muted
        loop
        playsInline
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        className="hero-toggle"
        aria-label={playing ? "Videoyu duraklat" : "Videoyu oynat"}
        onClick={() => {
          const player = video.current;
          if (player.paused) player.play().catch(() => setPlaying(false));
          else player.pause();
        }}
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
    </>
  );
}

export default function Home() {
  const { member, profile, hidden, hide, blocked } = useApp();
  const community = useApiData(() => searchCommunity("", true, 3), []);
  const catalog = useApiData(fetchSkills, []);
  const topics = apiBase
    ? (catalog.data ?? []).slice(0, covers.length).map((skill) => skill.name)
    : categories;
  const incomplete = !(
    profile.offered.some((item) => item.active !== false) &&
    profile.wanted.some((item) => item.active !== false) &&
    profile.city
  );
  return (
    <>
      <section className="hero mint">
        <HeroVideo />
        <div>
          <span className="badge">
            <Sparkles /> Birlikte daha güzel!
          </span>
          <h1>
            Herkesin paylaşacak <br />
            bir <em>yeteneği</em> var.
          </h1>
          <p>
            Yeteneklerini keşfet, paylaş ve karşılıklı takasın gücünü hisset.
          </p>
          <div className="row">
            <a className="btn" href={member ? "#/basla" : "#/uye"}>
              {member ? "Profilimi düzenle" : "Topluluğa katıl"} <ArrowRight />
            </a>
            <a className="btn outline" href="#/kesfet">
              Hizmetleri keşfet
            </a>
          </div>
        </div>
      </section>
      <div className="ribbon">
        Yeteneklerini paylaş <b>✦</b> İhtiyaçlarını karşıla <b>✦</b> Yeni
        insanlar tanı
      </div>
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
            {apiBase ? "Tüm hizmetleri keşfet" : "Tüm kategorileri keşfet"}{" "}
            <ArrowRight />
          </a>
        </div>
        <div className="categories">
          {topics.map((c, i) => (
            <a
              key={c}
              className="paper category"
              href={
                apiBase
                  ? `#/kesfet?q=${encodeURIComponent(c)}`
                  : "#/kesfet?cat=" + i
              }
            >
              <img src={photo(covers[i])} alt="" />
              <div className="row between">
                {c}
                <ArrowUpRight />
              </div>
            </a>
          ))}
        </div>
      </section>
      <section className="block two paper pad">
        <img
          loading="lazy"
          className="fill"
          src={photo(7)}
          alt="Birlikte öğrenen topluluk"
        />
        <div className="stack pad">
          <h2>Takas yapmak çok kolay!</h2>
          {steps.map(([t, d, I], i) => (
            <div className="step" key={t}>
              <span className={i % 2 ? "lilac" : "mint"}>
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
      <section className="block lilac center pad round">
        <h2>Yetenekleriniz birbirini tamamlasın.</h2>
        <div className="row pair">
          {people.slice(0, 2).map((p, i) => (
            <React.Fragment key={i}>
              {i === 1 && (
                <div className="stack">
                  <Sparkles />
                  <ArrowLeftRight />
                </div>
              )}
              <article className="paper pad stack">
                <Avatar p={p} />
                <h3>{p.name}</h3>
                <span className="mint">Sunuyor · {p.title}</span>
                <span className="lilac">Arıyor · {p.wants[0]}</span>
              </article>
            </React.Fragment>
          ))}
        </div>
        <a className="btn" href="#/eslesmeler">
          Eşleşmelerini keşfet <ArrowRight />
        </a>
      </section>
      <section className="block">
        <div className="row between">
          <h2>Takas arkadaşlarını keşfet.</h2>
          <a className="link" href="#/kesfet?people=1">
            Tümünü gör <ArrowRight />
          </a>
        </div>
        <div className="grid">
          {(apiBase ? (community.data ?? []) : people)
            .filter((p) => !blocked.includes(p.id))
            .slice(0, 3)
            .map((p) => (
              <PersonCard p={p} compact key={p.id} />
            ))}
        </div>
      </section>
      <section className="block two paper cta">
        <div className="pad stack">
          <h2>Senin de paylaşacak bir yeteneğin var!</h2>
          <p>
            Yeteneklerini paylaşmaya ve yeni insanlarla tanışmaya bugün başla.
          </p>
          <a className="btn" href={member ? "#/kesfet" : "#/uye"}>
            {member ? "Keşfet" : "Ücretsiz üye ol"} <ArrowRight />
          </a>
        </div>
        <img
          className="fill"
          loading="lazy"
          src={photo(5)}
          alt="Birlikte yemek yapan arkadaşlar"
        />
      </section>
    </>
  );
}
