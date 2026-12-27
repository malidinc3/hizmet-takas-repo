import React, { useEffect, useRef, useState } from "react";
import { Failure, Loading, useApp } from "../common";
import { apiRequest } from "../services/api";

export default function MatchModeration() {
  const { profile } = useApp();
  const [cards, setCards] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [offset, setOffset] = useState(0);
  const [next, setNext] = useState(null);
  useEffect(() => {
    let active = true;
    setCards(null); setError(""); setNote("");
    setNext(null);
    apiRequest("/moderation/matches?offset=" + offset, "GET", undefined, profile.id).then(
      data => { if (active) { setCards(data.cards); setNext(data.next_offset); } },
      err => active && setError(err.message));
    return () => { active = false; };
  }, [profile.id, version, offset]);
  const card = cards?.[0];
  const opened = useRef(0);
  useEffect(() => { opened.current = performance.now(); }, [card]);
  const audit = card && card.bucket !== "ready";
  async function decide(status) {
    setBusy(true); setError("");
    try {
      const seconds = Math.min(86400, Math.round((performance.now()-opened.current)/1000));
      await apiRequest("/moderation/matches/" + card.key + "?offset=" + offset, "POST", {status, reason: note, seconds}, profile.id);
      setCards(rows => rows.filter(item => item.key !== card.key));
      setNote("");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="paper pad stack">
    <h1>Eşleşme onayları</h1>
    {error && <Failure message={error}/>}
    {!cards && !error && <Loading/>}
    <button className="btn outline" disabled={busy} onClick={() => refresh(n => n+1)}>Listeyi yenile</button>
    {offset > 0 && <button className="btn outline" disabled={busy} onClick={() => setOffset(offset-500)}>Önceki sayfa</button>}
    {next != null && <button className="btn outline" disabled={busy} onClick={() => setOffset(next)}>Sonraki sayfa</button>}
    {cards && <p>{cards.length} aday bekliyor.</p>}
    {card && <article className="stack">
      <h2>{Math.round(card.total)} / 100</h2>
      {audit && <p>Kalite kontrol örneği · {card.specialty_review ? "Hizmet ayrıntılarını karşılaştırın" : card.title_review ? "Başlıklar farklı, açıklamalar benzer" : card.bucket === "flagged" ? "Koşul uyuşmazlığı" : "Düşük puan"}. Karar kalite ölçümüne kaydedilir.</p>}
      <p>{card.reason}</p>
      {card.legs.map(leg => <div className="soft-blue pad round" key={leg.want_id}>
        <p><b>İhtiyaç</b> · {leg.need}</p><p><b>Teklif</b> · {leg.offer}</p>
      </div>)}
      <label>Karar notu<input maxLength={500} value={note} onChange={e => setNote(e.target.value)}/></label>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => decide("approved")}>{audit ? "Kaçırılan uygun takas" : "Onayla"}</button>
        <button className="btn outline" disabled={busy} onClick={() => decide("rejected")}>Reddet</button>
      </div>
    </article>}
  </section>;
}
