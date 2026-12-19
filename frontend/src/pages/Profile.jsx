import React from "react";
import {
  Pencil,
  MessageCircle,
  ArrowLeftRight,
  MapPin,
  CalendarDays,
  Star,
  MessagesSquare,
  Repeat2,
  Share2,
  ArrowRight,
} from "lucide-react";
import { people, locationText } from "../data";
import { Avatar, useApp, Failure, Loading, useShare } from "../common";
import { profileContent } from "../services/profileService";
import { Gallery, Reviews } from "../components/ProfileMedia";
import Tabs from "../components/Tabs";
import ListingCard from "../components/ListingCard";
import OwnListings from "../components/OwnListings";
import Portfolio from "../Portfolio";
import { apiBase } from "../services/api";
import { fetchPerson, useApiData } from "../services/community";

function Listings({ items, person, own, wanted }) {
  if (own) return <OwnListings key={String(wanted)} wanted={wanted} />;
  const empty = wanted ? "Henüz ihtiyaç eklenmedi." : "Henüz aktif hizmet yok.";
  return (
    <>
      {!items.length ? (
        <p className="paper pad">{empty}</p>
      ) : (
        <div className="grid">
          {items.map((item, i) => (
            <ListingCard item={item} wanted={wanted} key={item.id ?? i}>
              {!wanted && (
                <a
                  className="link"
                  href={
                    "#/hizmet/" +
                    person.id +
                    (person.remote
                      ? "?service=" + item.id
                      : i
                        ? "?service=" + i
                        : "")
                  }
                >
                  Hizmeti incele <ArrowRight />
                </a>
              )}
            </ListingCard>
          ))}
        </div>
      )}
    </>
  );
}
export default function Profile({ id, tab }) {
  const { profile, blocked, action } = useApp(),
    own = id === "ben",
    share = useShare();
  const remote = useApiData(
    () => fetchPerson(own ? profile.id : Number(id), undefined, true),
    [id, own && profile.id],
  );
  const p = own
    ? { ...profile, reviews: remote.data?.reviews ?? profile.reviews }
    : apiBase
      ? remote.data
      : people[id];
  const index = [0, 1, 2, 3].includes(+tab) ? +tab : 0;
  if (apiBase && (!own || index === 3)) {
    if (remote.error) return <Failure message={remote.error} />;
    if (!remote.data) return <Loading />;
  }
  if (!p || (!own && !Number.isInteger(p.id)))
    return <Failure message="Profil bulunamadı" />;
  if (!own && blocked.includes(p.id))
    return (
      <Failure message="Bu kullanıcıyı engelledin. Yeni mesaj veya teklif gönderemezsin." />
    );
  const { offers, needs, works, reviews } = profileContent(p, own);
  const average = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(
        1,
      )
    : null;
  const items = ["Hizmetler", "İhtiyaçlar", "Portföy", "Değerlendirmeler"].map(
    (name, i) => ({
      name,
      count: [own ? p.offered : offers, own ? p.wanted : needs, works, reviews][
        i
      ].length,
    }),
  );
  return (
    <div className="stack profile">
      <section className="paper pad row profile-head">
        <Avatar p={p} size={100} />
        <div>
          <h1>{p.name || "Demo Üye"}</h1>
          <small>
            <MapPin />
            {locationText(p) || "Konum belirtilmedi"}
          </small>
        </div>
        <div className="row profile-actions">
          {own ? (
            <a className="btn" href="#/basla">
              <Pencil /> Profili düzenle
            </a>
          ) : (
            <>
              <button
                className="btn"
                onClick={() => action("Takas teklif et", p)}
              >
                <ArrowLeftRight /> Takas teklifi gönder
              </button>
              <button
                className="btn message-action"
                onClick={() => action("Mesaj gönder", p)}
              >
                <MessageCircle /> Mesaj gönder
              </button>
            </>
          )}
          <button className="btn outline" onClick={share}>
            <Share2 /> Profili paylaş
          </button>
        </div>
      </section>
      <section className="paper pad">
        <div className="bio">
          <h3>Hakkında</h3>
          <p>{p.bio || "Henüz bir tanıtım eklenmedi."}</p>
          <small>
            <MapPin />
            {locationText(p) || "Belirtilmedi"}
            {!p.remote && (
              <>
                {" "}
                <CalendarDays />
                {own ? "Demo üyeliği" : "Kasım 2026'dan beri üye"}
              </>
            )}
          </small>
        </div>
      </section>
      <div className="grid stats">
        {[
          [Star, "Ortalama puan", average ? average + "/5" : "Henüz puan yok"],
          [MessagesSquare, "Değerlendirme sayısı", reviews.length],
          ...(!p.remote ? [[Repeat2, "Tamamlanan takas", p.swaps || 0]] : []),
        ].map(([I, t, n]) => (
          <div key={t} className="paper row">
            <I />
            <div>
              <h3>{n}</h3>
              <small>{t}</small>
            </div>
          </div>
        ))}
      </div>

      <Tabs
        label="Profil içeriği"
        items={items}
        selected={index}
        onSelect={(i) => {
          location.hash = "/profil/" + id + (i ? "?tab=" + i : "");
        }}
      >
        {index < 2 ? (
          <Listings
            items={index ? needs : offers}
            person={p}
            own={own}
            wanted={index === 1}
          />
        ) : index === 2 ? (
          own && !apiBase ? (
            <Portfolio />
          ) : (
            <Gallery p={p} works={works} />
          )
        ) : (
          <Reviews p={p} rows={reviews} average={average} />
        )}
      </Tabs>
      {!own && (
        <div className="row safety-links">
          {["Kullanıcıyı şikâyet et", "Kullanıcıyı engelle"].map((label) => (
            <button key={label} onClick={() => action(label, p)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
