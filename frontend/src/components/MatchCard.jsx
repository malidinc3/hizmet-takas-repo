import React from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  EyeOff,
  MapPin,
  MessageCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Avatar, useApp } from "../common";
import { locationText } from "../data";
import { apiBase, modeLink } from "../services/api";

function ExchangeSide({ title, giver, receiver }) {
  return (
    <div className="match-side">
      <h3>{title}</h3>
      <div className="row">
        <span className="soft-blue">
          {giver} sunuyor{giver === "Sen" ? "sun" : ""}
        </span>
        <span className="pale-blue">
          {receiver} arıyor{receiver === "Sen" ? "sun" : ""}
        </span>
      </div>
    </div>
  );
}
export default function MatchCard({ match, hide, preview }) {
  const { action } = useApp();
  const { person, offer, requested, reason, score } = match;
  const first = person.name.split(" ")[0];
  return (
    <article className="paper match-card stack">
      <div className="match-identity">
        <Avatar p={person} size={70} />
        <div>
          <h2>{person.name}</h2>
          <small>
            <MapPin />
            {locationText(person)} · {person.mode}
          </small>
        </div>
        {match.catalogMatch ? (
          <div className="match-score">
            <small>Katalog eşleşmesi</small>
            <small>Hizmet detaylarını doğrula</small>
          </div>
        ) : (
          <div className="match-score">
            <Sparkles />
            <b>
              {score}
              <span>/100</span>
            </b>
            <small>
              {person.remote ? "Karşılıklı eşleşme" : "Örnek uyum puanı"}
            </small>
          </div>
        )}
      </div>
      <div className="match-exchange">
        <ExchangeSide title={offer.title} giver="Sen" receiver={first} />
        <span className="match-arrows">
          <ArrowLeftRight />
        </span>
        <ExchangeSide title={requested} giver={first} receiver="Sen" />
      </div>
      <details className="match-reason">
        <summary>
          <Sparkles />
          Neden eşleştik?
          <ChevronDown />
        </summary>
        <p>{reason || "Bu öneri için henüz bir açıklama yok."}</p>
      </details>
      <div className="row match-actions">
        {!preview && (
          <button
            className="btn"
            onClick={() =>
              action(
                "Takas teklif et",
                { ...person, title: requested },
                offer.title,
              )
            }
          >
            <ArrowLeftRight />
            Takas teklifi gönder
          </button>
        )}
        <button
          className="btn message-action"
          onClick={() => action("Mesaj gönder", person)}
        >
          <MessageCircle />
          Mesaj gönder
        </button>
        <a
          className="btn outline"
          href={
            apiBase && preview
              ? modeLink(`/profil/${person.id}`)
              : "#/profil/" + person.id
          }
        >
          <UserRound />
          Profili incele
        </a>
        <button
          className="link hide-suggestion"
          onClick={() => hide(person.id)}
        >
          <EyeOff />
          Öneriyi gizle
        </button>
      </div>
    </article>
  );
}
