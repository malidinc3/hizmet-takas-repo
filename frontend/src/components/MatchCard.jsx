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

export default function MatchCard({ match, hide, preview }) {
  const { action } = useApp();
  const { person, offer, requested, reason, score } = match;
  const hasScore = Number.isFinite(score) && score >= 0 && score <= 100;
  const location = [locationText(person), person.mode].filter(Boolean).join(" · ");
  return (
    <article className="paper match-card stack">
      <div className="match-identity">
        <Avatar p={person} size={70} />
        <div>
          <h2>{person.name}</h2>
          {location && <small><MapPin /> {location}</small>}
        </div>
        {match.catalogMatch ? (
          <div className="match-score">
            <small>Katalog eşleşmesi</small>
            <small>Hizmet detaylarını doğrula</small>
          </div>
        ) : (
          <div className="match-score">
            {hasScore && (
              <>
                <Sparkles />
                <b>{score}<span>/100</span></b>
              </>
            )}
            <small>
              {person.remote ? "Karşılıklı eşleşme" : "Örnek uyum puanı"}
            </small>
          </div>
        )}
      </div>
      <div className="match-exchange">
        <div className="match-side">
          <small>Sunacağın hizmet</small>
          <h3>{offer.title}</h3>
        </div>
        <div className="match-side">
          <small>Alacağın hizmet</small>
          <h3>{requested}</h3>
        </div>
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
