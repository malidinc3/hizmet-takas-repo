import React, { useState } from "react";
import { ArrowLeftRight, Bell, Check, CheckCheck, CircleCheck, CircleX, MessageCircle, RefreshCw, Star } from "lucide-react";
import { useApp } from "../common";
import { readPreferences, showNotice } from "../services/noticePreferences";
import { apiBase } from "../services/api";
import { useApiData, useInboxRefresh } from "../services/community";
import { Loaded, useCommunityRequest } from "./CommunityTools";
import "./notifications.css";

const types = {
  message: ["Yeni mesaj", MessageCircle, "blue"],
  exchange_pending: ["Yeni takas teklifi", ArrowLeftRight, "soft-blue"],
  exchange_accepted: ["Takas teklifi kabul edildi", CircleCheck, "soft-blue"],
  exchange_completed: ["Takas tamamlandı", CheckCheck, "soft-blue"],
  exchange_rejected: ["Takas teklifi reddedildi", CircleX, "blue"],
  exchange_cancelled: ["Takas teklifi iptal edildi", CircleX, "blue"],
  review_received: ["Yeni değerlendirme aldın", Star, "blue"],
};

export function sampleNotifications() {
  const completed = { exchange_id: 103, person: "Selin Aydın", services: "İngilizce pratiği ⇄ Logo tasarımı" };
  return [
    ["exchange_pending", 5, { exchange_id: 105, person: "Deniz Kaya", services: "Gitar dersi ⇄ Fotoğraf çekimi" }],
    ["exchange_accepted", 42, { exchange_id: 104, person: "Ece Yılmaz", services: "Yoga dersi ⇄ Web tasarımı" }],
    ["review_received", 180, { ...completed, rating: 5, text: "Ders çok keyifli geçti. Özellikle günlük konuşma pratiği çok faydalıydı." }],
    ["exchange_completed", 1440, completed],
    ["exchange_pending", 1680, { exchange_id: 102, person: "Can Demir", services: "Video düzenleme ⇄ Piyano dersi" }],
  ].map(([kind, minutes, info], id) => {
    const created_at = new Date(Date.now() - minutes * 60000).toISOString();
    return { ...info, id, kind, created_at, read_at: id < 2 ? null : created_at };
  });
}

function destination(row) {
  if (row.kind === "review_received")
    return "#/profil/ben?tab=3" + (row.exchange_id ? "&exchange=" + row.exchange_id : "");
  if (row.kind === "message" || row.message_id)
    return "#/mesajlar" + (row.conversation_id ? "/" + row.conversation_id : "");
  return "#/takaslar";
}

function description(row, context, profile) {
  if (row.person) return row.person + " · " + (row.rating ? row.rating + "/5 · " + row.text : row.services);
  if (row.kind === "message" || row.message_id) {
    const chat = context?.chats.find(item => item.id === row.conversation_id);
    const subject = row.message_exchange_id ? "Takas #" + row.message_exchange_id : "Konuşmayı aç";
    return [chat?.name, subject].filter(Boolean).join(" · ");
  }
  if (row.kind === "review_received") {
    const review = context?.reviews.find(item => item.exchange_id === row.exchange_id);
    if (review) return [review.rating + "/5", review.comment || "Takas #" + row.exchange_id].join(" · ");
  }
  const exchange = context?.exchanges.find(item => item.id === row.exchange_id);
  const serviceId = exchange?.sender_id === profile.id ? exchange?.offered_service_id : exchange?.requested_service_id;
  const title = profile.offered.find(item => item.id === serviceId)?.title;
  const action = row.kind === "review_received" ? "Değerlendirmelere git" : "Takaslarım’a git";
  const note = row.kind === "exchange_pending" && exchange?.message;
  return [title, row.exchange_id && "Takas #" + row.exchange_id, note || action].filter(Boolean).join(" · ");
}

function timestamp(date) {
  const minutes = Math.floor((Date.now() - date) / 60000);
  if (minutes < 1) return "Az önce";
  if (minutes < 60) return minutes + " dakika önce";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === new Date().toDateString()) return Math.floor(minutes / 60) + " saat önce";
  const day = date.toDateString() === yesterday.toDateString() ? "Dün" :
    date.toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  return day + " · " + date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

export function Notifications({ samples, setSamples }) {
  const { profile } = useApp();
  const { actor, request, version, refresh, busy, error, act } = useCommunityRequest();
  useInboxRefresh(actor, refresh);
  const [before, setBefore] = useState(null);
  const [unread, setUnread] = useState(false);
  const [preferences] = useState(() => {
    if (apiBase) return {};
    try { return readPreferences(actor); } catch { return {}; }
  });
  const notices = useApiData(() => {
    const params = new URLSearchParams();
    if (before) params.set("before_id", before);
    if (unread) params.set("unread", "true");
    return request("/notifications" + (params.size ? "?" + params : ""));
  }, [actor, version, before, unread]);
  const result = apiBase ? notices : { data: samples.filter(row => !unread || !row.read_at) };
  // Keep the list usable even when optional conversation or exchange details fail.
  const context = useApiData(async () => {
    const rows = notices.data || [];
    const [chats, exchanges, reviews] = await Promise.all([
      rows.some(row => row.conversation_id) ? request("/conversations?include_preview=true").catch(() => []) : [],
      rows.some(row => row.exchange_id) ? request("/exchanges").catch(() => []) : [],
      rows.some(row => row.kind === "review_received") ? request(`/users/${actor}/reviews`).catch(() => []) : [],
    ]);
    return { chats, exchanges, reviews };
  }, [actor, notices.data]);

  function markRead(id) {
    if (!apiBase) {
      setSamples(rows => rows.map(row => row.id === id ? { ...row, read_at: new Date().toISOString() } : row));
      return;
    }
    act(async () => {
      await request(`/notifications/${id}/read`, "PATCH");
      window.dispatchEvent(new Event("inbox-read"));
    });
  }

  return <section className="notices" aria-label="Bildirimler">
    <div className="row between">
      <h1>Bildirimler</h1>
      {apiBase ? <button className="notice-action" title="Yenile" aria-label="Yenile"
        onClick={() => refresh(n => n + 1)}><RefreshCw size={18} /></button> : <small>Örnek veriler</small>}
    </div>
    <div className="notice-panel">
      <div className="notice-filters">
        {[false, true].map(value => <button key={String(value)} aria-pressed={unread === value}
          onClick={() => { setUnread(value); setBefore(null); }}>{value ? "Okunmamış" : "Tümü"}</button>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <Loaded result={result} empty={<span className="notice-empty"><Bell size={26} />
        {unread ? "Okunmamış bildirimin yok." : before ? "Daha eski bildirimin yok." : "Henüz bildirimin yok."}</span>}>
        {rows => <>
          {rows.some(row => !showNotice(row.kind, preferences)) &&
            <small>Bildirim tercihlerin nedeniyle bazı kayıtlar gizli.</small>}
          {rows.filter(row => showNotice(row.kind, preferences)).map(row => {
            const [title, Icon, tone] = types[row.kind] || [row.kind, Bell, "blue"];
            const date = new Date(row.created_at);
            const label = row.message_exchange_id ? "Yeni takas mesajı" : title;
            return <article className="notice-item" key={row.id}>
              <a href={destination(row)} aria-label={label} aria-describedby={"notice-" + row.id}>
                <span className="notice-symbol" data-tone={tone}><Icon size={21} aria-hidden="true" /></span>
                <span>
                  <span className="notice-title">{label}</span>
                  <span className="notice-detail" id={"notice-" + row.id}>{description(row, context.data, profile)}</span>
                  <time dateTime={row.created_at} title={date.toLocaleString("tr-TR")}>{timestamp(date)}</time>
                </span>
              </a>
              {!row.read_at && <button className="notice-action" title="Okundu olarak işaretle"
                aria-label="Okundu olarak işaretle" disabled={busy} onClick={() => markRead(row.id)}>
                <Check size={18} />
              </button>}
            </article>;
          })}
          {rows.length === 30 && <button className="notice-page" onClick={() => setBefore(rows.at(-1).id)}>Eski bildirimler</button>}
        </>}
      </Loaded>
      {before && <button className="notice-page" onClick={() => setBefore(null)}>Yeni bildirimler</button>}
    </div>
  </section>;
}
