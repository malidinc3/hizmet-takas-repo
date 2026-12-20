import React, { useState } from "react";
import { ArrowLeftRight, Share2 } from "lucide-react";
import { people, locationText, categories } from "./data";
import { Avatar, useApp, Failure, Loading, useShare } from "./common";
import { Gallery, Reviews } from "./components/ProfileMedia";
import { getService } from "./services/profileService";
import { apiBase } from "./services/api";
import { fetchPerson, useApiData } from "./services/community";
export function Detail({ id, service }) {
  const remote = useApiData(
    () => fetchPerson(Number(id), undefined, true),
    [id],
  );
  const person = apiBase ? remote.data : people[id];
  const listing =
    service == null
      ? person?.offered?.[0]
      : person?.offered?.find((item) => item.id === Number(service));
  const p = apiBase
    ? listing && { ...person, ...listing, id: person.id, listingId: listing.id }
    : Number.isInteger(person?.id)
      ? getService(person, Number(service ?? 0))
      : null;
  const { blocked, action, member, profile } = useApp(),
    share = useShare();
  const [selected, choose] = useState(0),
    [all, expand] = useState(false),
    [more, read] = useState(false);
  if (id === "kaldirildi")
    return <Failure message="Hizmet yayından kaldırılmış" />;
  if (apiBase && remote.error) return <Failure message={remote.error} />;
  if (apiBase && !remote.data) return <Loading />;
  if (!Number.isInteger(p?.id)) return <Failure message="Hizmet bulunamadı" />;
  if (blocked.includes(p.id)) return <Failure message="Hizmete erişilemiyor" />;
  const want = p.wants[selected],
    meta = [p.mode, p.level, locationText(p)].filter(Boolean).join(" · ");
  return (
    <div className="detail stack">
      <section className="mint pad round two">
        <div className="stack">
          <button className="link" onClick={share}>
            <Share2 /> Paylaş
          </button>
          <h1>{p.title}</h1>
          <p>{p.description}</p>
          <small>{meta}</small>
        </div>
        <img className="cover" src={p.cover} alt={p.title} />
      </section>
      <section className="paper pad stack center">
        <h2>Birlikte takas yapalım!</h2>
        <div className="exchange">
          <div className="mint pad round">
            <small>Alacağın hizmet</small>
            <h3>{p.title}</h3>
          </div>
          <ArrowLeftRight className="large" />
          <div className="lilac pad round stack">
            <b>
              {p.wants.length
                ? "Sunabileceğin hizmeti seç"
                : "Bu kullanıcı henüz ihtiyaç eklememiş."}
            </b>
            {p.wants.slice(0, all ? undefined : 2).map((w, i) => (
              <label className="row" key={w}>
                <input
                  type="radio"
                  name="need"
                  checked={selected === i}
                  onChange={() => choose(i)}
                />
                {w}
              </label>
            ))}
            {p.wants.length > 2 && (
              <button
                className="link"
                onClick={() => {
                  if (all && selected > 1) choose(0);
                  expand(!all);
                }}
              >
                {all ? "Daha az göster" : "Diğer ihtiyaçlar"}
              </button>
            )}
          </div>
        </div>
        <b>{want && `${p.title} ⇄ ${want}`}</b>
        <button
          className="btn"
          onClick={() => action("Takas teklif et", p, want)}
        >
          Takas teklifi gönder
        </button>
        {!member && (
          <p className="mint round reminder">
            Teklif ve mesaj göndermek için{" "}
            <a href="#/giris" className="link">
              giriş yap
            </a>
            .
          </p>
        )}
      </section>
      <section className="paper pad stack">
        <h2>Hizmet hakkında</h2>
        <p>
          {p.description}{" "}
          {!p.remote &&
            more &&
            "Önce neye ihtiyacın olduğunu konuşalım. Ardından örnekler üzerinden ilerleyip çalışmamızı birlikte değerlendirelim."}
        </p>
        {!p.remote && (
          <button className="link" onClick={() => read(!more)}>
            {more ? "Kısalt" : "Devamını oku"}
          </button>
        )}
        <small>{[categories[p.cat], meta].filter(Boolean).join(" · ")}</small>
      </section>
      <section className="paper pad stack">
        <h2>Bu yeteneğin sahibi.</h2>
        <div className="step">
          <Avatar p={p} size={86} />
          <div>
            <h3>{p.name}</h3>
            <small>
              {locationText(p)} {p.rating != null && `· ★ ${p.rating}`}{" "}
              {!p.remote && `· ${p.swaps} takas`}
            </small>
            <p>{p.bio}</p>
          </div>
        </div>
        <div className="row">
          <a className="btn" href={"#/profil/" + p.id}>
            Profili incele
          </a>
          <button
            className="btn outline"
            onClick={() => action("Mesaj gönder", p)}
          >
            Mesaj gönder
          </button>
        </div>
      </section>
      <section className="stack">
        <h2>Sen de yardımcı olabilirsin!</h2>
        {p.wants.slice(0, all ? undefined : 2).map((w, i) => (
          <details className="lilac round pad" key={w}>
            <summary>{w}</summary>
            <p>
              {p.remote
                ? p.wanted[i]?.description
                : people.find((x) => x.title === w)?.description}
            </p>
            {!p.remote && (
              <p>
                {categories[people.find((x) => x.title === w)?.cat]} · Orta ·{" "}
                {p.mode} · Öncelik {i ? "Normal" : "Yüksek"}
              </p>
            )}
            <button
              className="btn"
              onClick={() => {
                choose(i);
                action("Takas teklif et", p, w);
              }}
            >
              Bu hizmeti sunabilirim
            </button>
          </details>
        ))}
        {p.wants.length > 2 && (
          <button
            className="link"
            onClick={() => {
              expand(!all);
              if (all && selected > 1) choose(0);
            }}
          >
            {all ? "Kapat" : "Tüm ihtiyaçları göster"}
          </button>
        )}
      </section>
      <Gallery
        p={p}
        works={p.remote && member && profile.id === p.id
          ? profile.portfolio?.filter(work => work.serviceId === p.listingId)
          : p.remote ? p.portfolio?.filter(work => work.serviceId === p.listingId) : undefined}
      />
      <Reviews p={p} />
      <div className="row">
        {["Hizmeti şikâyet et", "Kullanıcıyı engelle"].map((t) => (
          <button className="link" key={t} onClick={() => action(t, p)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
