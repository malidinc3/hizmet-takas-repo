import React, { useState } from "react";
import "./detail.css";
import { ArrowLeftRight, Flag, MessageCircle, Share2, Star, UserRound } from "lucide-react";
import { people, locationText, modes } from "./data";
import { Avatar, useApp, Failure, Loading, useShare } from "./common";
import { Reviews } from "./components/ProfileMedia";
import { getService, profileContent } from "./services/profileService";
import { apiBase } from "./services/api";
import { fetchPerson, useApiData } from "./services/community";
export function Detail({ id, service }) {
  const { blocked, action, member, profile } = useApp();
  const own = apiBase && member && Number(id) === profile.id;
  const remote = useApiData(
    () => own ? Promise.resolve(null) : fetchPerson(Number(id), undefined, true, undefined, { withPortfolio: false }),
    [id, own],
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
  const share = useShare();
  const [selected, choose] = useState(0),
    [all, expand] = useState(false);
  if (id === "kaldirildi")
    return <Failure message="Hizmet yayından kaldırılmış" />;
  if (own)
    return <section className="paper pad stack">
      <h1>Bu ilan sana ait</h1>
      <a className="btn" href="#/profil/ben">Hizmetlerimi yönet</a>
    </section>;
  if (apiBase && remote.error) return <Failure message={remote.error} />;
  if (apiBase && !remote.data) return <Loading />;
  if (!Number.isInteger(p?.id)) return <Failure message="Hizmet bulunamadı" />;
  if (blocked.includes(p.id)) return <Failure message="Hizmete erişilemiyor" />;
  const { needs, reviews } = profileContent(p, false);
  const selectedNeed = needs[selected];
  const categoryName = (item) =>
    item.category || p.categories?.find((category) => category.id === item.categoryId)?.name;
  const meta = [
    ["Kategori", categoryName(p)],
    ["Hizmet biçimi", p.mode === modes[2] ? "Yüz yüze ve çevrim içi" : p.mode ?? modes[0]],
    ["Hizmet verenin deneyim seviyesi", p.level],
    ["Konum", locationText(p)],
  ];

  return (
    <div className="detail stack">
      <section className="detail-overview soft-blue pad round">
        <div className="stack">
          <button className="link" onClick={share}>
            <Share2 size={18} /> Paylaş
          </button>
          <h1>{p.title}</h1>
          <p>{p.description}</p>
          <dl className="detail-meta">
            {meta.map(([label, value]) => value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="detail-owner stack">
          <div className="row">
            <Avatar p={p.remote ? p : { ...p, image: "" }} size={64} />
            <div>
              <h2>{p.name}</h2>
              {reviews.length > 0 && (
                <small>
                  <Star aria-hidden="true" /> {p.rating}/5 · {reviews.length} değerlendirme
                </small>
              )}
            </div>
          </div>
          {p.bio && <p>{p.bio}</p>}
          <div className="row">
            <a className="btn" href={"#/profil/" + p.id}>
              <UserRound size={18} /> Profili incele
            </a>
            <button className="btn message-action" onClick={() => action("Mesaj gönder", p)}>
              <MessageCircle size={18} /> Mesaj gönder
            </button>
          </div>
        </div>
      </section>

      <section className="paper pad stack center">
        <h2>Birlikte takas yapalım!</h2>
        <div className="exchange">
          <div className="soft-blue round detail-side">
            <small>Alacağın hizmet</small>
            <h3>{p.title}</h3>
            {categoryName(p) && <small>{categoryName(p)}</small>}
          </div>
          <ArrowLeftRight aria-hidden="true" />
          <div className="pale-blue round detail-side">
            <small>Sunabileceğin hizmet</small>
            {selectedNeed ? (
              <>
                <h3>{selectedNeed.title}</h3>
                {categoryName(selectedNeed) && <small>{categoryName(selectedNeed)}</small>}
                <p>{selectedNeed.description}</p>
              </>
            ) : <p>Bu kullanıcı henüz ihtiyaç eklememiş.</p>}
          </div>
        </div>
        {needs.length > 1 && (
          <fieldset className="detail-choices">
            <legend>Sunabileceğin hizmeti seç</legend>
            {needs.slice(0, all ? undefined : 2).map((need, i) => (
              <label key={need.id ?? i}>
                <input type="radio" name="need" checked={selected === i} onChange={() => choose(i)} />
                {need.title}
              </label>
            ))}
            {needs.length > 2 && (
              <button className="link" onClick={() => {
                if (all && selected > 1) choose(0);
                expand(!all);
              }}>
                {all ? "Daha az göster" : "Diğer ihtiyaçlar"}
              </button>
            )}
          </fieldset>
        )}
        <button className="btn" onClick={() => action("Takas teklif et", p, selectedNeed?.title)}>
          Takas teklifi gönder
        </button>
        {!member && (
          <p className="soft-blue round reminder">
            Teklif ve mesaj göndermek için <a href="#/giris" className="link">giriş yap</a>.
          </p>
        )}
      </section>

      {reviews.length > 0 && <Reviews p={p} rows={reviews} />}
      <button className="detail-report" onClick={() => action("Hizmeti şikâyet et", p)}>
        <Flag aria-hidden="true" size={21} /> Hizmeti şikâyet et
      </button>
    </div>
  );
}
