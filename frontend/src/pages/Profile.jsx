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
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { people, locationText } from "../data";
import { Avatar, useApp, Failure, Loading, useShare } from "../common";
import { profileContent } from "../services/profileService";
import { Reviews } from "../components/ProfileMedia";
import Tabs from "../components/Tabs";
import ListingCard from "../components/ListingCard";
import OwnListings from "../components/OwnListings";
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
export default function Profile({ id, tab, exchange, sampleReview }) {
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
  // Preserve existing review links. Former portfolio links open services.
  const tabIds = [0, 1, 3];
  const index = Math.max(0, tabIds.indexOf(Number(tab)));
  if (apiBase && (!own || index === 2)) {
    if (remote.error) return <Failure message={remote.error} />;
    if (!remote.data) return <Loading />;
  }
  if (!p || (!own && !Number.isInteger(p.id)))
    return <Failure message="Profil bulunamadı" />;
  if (!own && blocked.includes(p.id))
    return (
      <Failure message="Bu kullanıcıyı engelledin. Yeni mesaj veya teklif gönderemezsin." />
    );
  const { offers, needs, reviews } = profileContent(p, own);
  if (!apiBase && own && sampleReview) {
    reviews.unshift({ ...sampleReview, author: sampleReview.person, exchange: sampleReview.services, date: "Örnek değerlendirme" });
  }
  const average = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(
        1,
      )
    : null;
  const items = [
    { name: "Hizmetler", count: (own ? p.offered : offers).length },
    { name: "İhtiyaçlar", count: (own ? p.wanted : needs).length },
    { name: "Değerlendirmeler", count: reviews.length },
  ];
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
            <>
              <a className="btn" href="#/basla">
                <Pencil /> Profili düzenle
              </a>
              <a className="btn outline" href="#/eslesmeler">
                <Sparkles aria-hidden="true" /> AI eşleşmelerimi gör
              </a>
            </>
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
        </div>
        <button
          className="icon profile-share"
          aria-label="Profili paylaş"
          title="Profili paylaş"
          onClick={share}
        >
          <Share2 aria-hidden="true" />
        </button>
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
          location.hash = "/profil/" + id + (i ? "?tab=" + tabIds[i] : "");
        }}
      >
        {index < 2 ? (
          <Listings
            items={index ? needs : offers}
            person={p}
            own={own}
            wanted={index === 1}
          />
        ) : (
          <Reviews p={p} rows={reviews} average={average} exchange={exchange} />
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
