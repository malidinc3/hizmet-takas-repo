import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, Send } from "lucide-react";
import "./messages.css";
import { Avatar, Failure, Loading, useApp } from "../common";
import { apiBase, apiRequest } from "../services/api";
import { useApiData, useInboxRefresh } from "../services/community";
import { go } from "../data";
import { ExchangeMessageDialog } from "./Exchanges";

export function CommunityAction({ person, title }) {
  const { request, act, busy, error } = useCommunityRequest();
  const { setBlocked, notify, close } = useApp();
  const block = title === "Kullanıcıyı engelle";
  const report = title.includes("şikâyet");
  return <form className="stack" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    act(async () => {
      if (block) {
        await request(`/blocks/${person.id}`, "PUT");
        setBlocked((old) => [...new Set([...old, person.id])]);
        notify("Kullanıcı engellendi.");
      } else if (report) {
        await request("/reports", "POST", {
          ...(title.startsWith("Hizmeti") && person.listingId ? { target_service_id: person.listingId } : { target_user_id: person.id }),
          reason_code: data.get("reason"), details: data.get("body") || null,
        });
        notify("Şikâyet incelemeye gönderildi.");
      } else {
        const conversation = await request("/conversations", "POST", { user_id: person.id });
        await request(`/conversations/${conversation.id}/messages`, "POST", { body: data.get("body") });
        close();
        go(`/mesajlar/${conversation.id}`);
      }
    });
  }}>
    <p>{person.name}</p>
    {block && <p>Bu kullanıcıyla yeni mesajlaşma ve takas teklifi engellenir.</p>}
    {report && <label>Şikâyet nedeni<select name="reason" required defaultValue=""><option value="" disabled>Seçiniz</option><option value="spam">Spam</option><option value="fraud">Dolandırıcılık</option><option value="harassment">Uygunsuz davranış</option><option value="other">Diğer</option></select></label>}
    {!block && <label>{report ? "Açıklama" : "Mesaj"}<textarea name="body" maxLength={2000} required={!report} /></label>}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="btn" disabled={busy}>{block ? "Engelle" : "Gönder"}</button>
  </form>;
}

export function useCommunityRequest() {
  const { profile } = useApp();
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = (path, method = "GET", data) => apiRequest(path, method, data, profile.id);
  async function act(operation) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await operation();
      refresh((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return { actor: profile.id, request, version, refresh, busy, error, act };
}

export function Loaded({ result, children, empty = "Henüz kayıt yok." }) {
  if (result.error) return <Failure message={result.error} />;
  if (result.data == null) return <Loading />;
  if (Array.isArray(result.data) && !result.data.length) return <p>{empty}</p>;
  return children(result.data);
}

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" });
const timeFormat = new Intl.DateTimeFormat("tr-TR", { timeStyle: "short" });

function MessageHistory({ rows, actor, name, openExchange }) {
  return [...rows].reverse().map((row, index, ordered) => {
    const date = new Date(row.created_at);
    const previous = ordered[index - 1];
    const newDay = !previous || date.toDateString() !== new Date(previous.created_at).toDateString();
    return (
      <React.Fragment key={row.id}>
        {newDay && <div className="inbox-date">{dateFormat.format(date)}</div>}
        <article className={row.sender_id === actor ? "inbox-bubble sent" : "inbox-bubble"}>
          {row.exchange_id && (
            <button className="inbox-exchange" onClick={() => openExchange(row.exchange_id)}>
              {row.sender_id === actor ? "Sen" : name} · Takas #{row.exchange_id}
              <span>Teklifi incele</span>
            </button>
          )}
          <p>{row.body}</p>
          <time dateTime={row.created_at}>{timeFormat.format(date)}</time>
        </article>
      </React.Fragment>
    );
  });
}

function Thread({ conversation, actor, request, version, busy, error, act }) {
  const [exchangeId, setExchangeId] = useState(null);
  const [message, setMessage] = useState("");
  const [before, setBefore] = useState(null);
  const history = useRef(null);
  const id = conversation.id;
  const messages = useApiData(
    () => request(`/conversations/${id}/messages${before ? `?before_id=${before}` : ""}`),
    [id, actor, version, before], true,
  );
  useEffect(() => {
    if (before || !messages.data?.length) return;
    const latest = Math.max(...messages.data.map((row) => row.id));
    apiRequest(`/conversations/${id}/read?through_id=${latest}`, "PATCH", undefined, actor)
      .then(() => window.dispatchEvent(new Event("inbox-read")))
      .catch(() => {});
  }, [messages.data, actor, id, before]);
  useLayoutEffect(() => {
    if (messages.data) history.current.scrollTop = before ? 0 : history.current.scrollHeight;
  }, [messages.data, before]);

  function send(event) {
    event.preventDefault();
    if (!message.trim()) return;
    act(async () => {
      await request(`/conversations/${id}/messages`, "POST", { body: message });
      setMessage("");
      setBefore(null);
    });
  }

  return (
    <div className="inbox-thread">
      <div className="inbox-person">
        <a className="inbox-back" href="#/mesajlar" aria-label="Konuşmalara dön"><ArrowLeft /></a>
        <a href={`#/profil/${conversation.otherId}`} aria-label={`${conversation.name} profilini aç`}>
          <Avatar p={conversation} size={40} />
        </a>
        <h2>{conversation.name}</h2>
      </div>
      <div ref={history} className="inbox-history" role="log" aria-label="Mesaj geçmişi" tabIndex={0}>
        <Loaded result={messages} empty="Bu konuşmada henüz mesaj yok.">
          {(rows) => <>
            {rows.length === 30 && <button className="link" onClick={() => setBefore(rows.at(-1).id)}>Eski mesajlar</button>}
            {before && <button className="link" onClick={() => setBefore(null)}>Yeni mesajlar</button>}
            <MessageHistory rows={rows} actor={actor} name={conversation.name} openExchange={setExchangeId} />
          </>}
        </Loaded>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <form className="inbox-composer" onSubmit={send}>
        <textarea aria-label="Mesaj" placeholder="Mesaj yaz…" rows={1} required maxLength={2000}
          value={message} readOnly={busy} onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }} />
        <button aria-label="Gönder" disabled={busy || !message.trim()}><Send size={20} /></button>
      </form>
      {exchangeId && <ExchangeMessageDialog id={exchangeId} version={version} close={() => setExchangeId(null)} />}
    </div>
  );
}

export function Messages({ id }) {
  const state = useCommunityRequest();
  const [selected, setSelected] = useState(id);
  const { actor, request, version, refresh } = state;
  useInboxRefresh(actor, refresh);
  const conversations = useApiData(async () => {
    const rows = await request("/conversations?include_preview=true");
    const people = await Promise.all(rows.map(async (row) => {
      const other = row.user_a_id === actor ? row.user_b_id : row.user_a_id;
      const name = row.name ?? (await request(`/users/${other}`)).name;
      return { ...row, otherId: other, name, image: row.avatar_url ? apiBase + row.avatar_url : undefined };
    }));
    return people.sort((a, b) =>
      Date.parse(b.last_message_at ?? b.created_at) - Date.parse(a.last_message_at ?? a.created_at)
    );
  }, [actor, version], true);
  const active = selected
    ? conversations.data?.find((row) => String(row.id) === String(selected))
    : conversations.data?.[0];
  useEffect(() => {
    if (!selected && active) setSelected(active.id);
  }, [selected, active]);
  return (
    <section className={id ? "inbox inbox-open" : "inbox"}>
      <div className="inbox-list">
        <div className="inbox-heading">
          <h1>Mesajlar</h1>
          <button aria-label="Yenile" onClick={() => refresh((n) => n + 1)}><RefreshCw size={18} /></button>
        </div>
        <div role="navigation" aria-label="Konuşmalar" className="inbox-links">
          <Loaded result={conversations} empty="Henüz konuşman yok. Bir profilden mesaj gönderebilirsin.">
            {(rows) => rows.map((row) => (
              <a key={row.id} href={`#/mesajlar/${row.id}`} aria-label={row.name}
                aria-current={active?.id === row.id ? "page" : undefined}>
                <Avatar p={row} size={40} />
                <span className="inbox-summary">
                  <strong>{row.name}</strong>
                  {row.last_message && <small>{row.last_exchange_id ? "Takas · " : ""}{row.last_message}</small>}
                </span>
              </a>
            ))}
          </Loaded>
        </div>
      </div>
      {active ? <Thread key={active.id} conversation={active} {...state} /> :
        <div className="inbox-empty">
          {id && <a href="#/mesajlar">Konuşmalara dön</a>}
          {conversations.data && <p>{id ? "Konuşma bulunamadı." : "Bir konuşma seç."}</p>}
        </div>}
    </section>
  );
}

const noticeText = { review_received: "Yeni de?erlendirme ald?n", message: "Yeni mesaj", exchange_pending: "Yeni takas teklifi", exchange_accepted: "Takas teklifi kabul edildi", exchange_rejected: "Takas teklifi reddedildi", exchange_cancelled: "Takas teklifi iptal edildi", exchange_completed: "Takas tamamlandı" };
export function Notifications() {
  const { actor, request, version, refresh, busy, error, act } = useCommunityRequest();
  useInboxRefresh(actor, refresh);
  const [before, setBefore] = useState(null);
  const notices = useApiData(() => request(`/notifications${before ? `?before_id=${before}` : ""}`), [actor, version, before]);
  return <section className="paper pad stack"><div className="row between"><h1>Bildirimler</h1><button onClick={() => refresh((n) => n + 1)}>Yenile</button></div>
    {error && <p className="error" role="alert">{error}</p>}
    <Loaded result={notices} empty="Henüz bildirimin yok.">{(rows) => <>
      {rows.map((row) => <article key={row.id} className="mint pad round row between"><div><a href={row.message_id ? `#/mesajlar${row.conversation_id ? `/${row.conversation_id}` : ""}` : "#/takaslar"}>{row.message_exchange_id ? "Yeni takas mesajı" : noticeText[row.kind] || row.kind}</a><p><small>{new Date(row.created_at).toLocaleString("tr-TR")}</small></p></div>
        {!row.read_at && <button disabled={busy} onClick={() => act(async () => {
          await request(`/notifications/${row.id}/read`, "PATCH");
          window.dispatchEvent(new Event("inbox-read"));
        })}>Okundu olarak işaretle</button>}</article>)}
      {rows.length === 30 && <button onClick={() => setBefore(rows.at(-1).id)}>Eski bildirimler</button>}
    </>}</Loaded>
    {before && <button onClick={() => setBefore(null)}>Yeni bildirimler</button>}
  </section>;
}

export function ModerationReports() {
  const { actor, request, version, busy, error, act } = useCommunityRequest();
  const [before, setBefore] = useState(null);
  const rows = useApiData(() => request(`/moderation/reports${before ? `?before_id=${before}` : ""}`), [actor, version, before]);
  return <section className="paper pad stack"><h1>Şikâyet yönetimi</h1>{error && <p role="alert">{error}</p>}
    <Loaded result={rows}>{(data) => <>{data.map((row) => <article className="mint pad round stack" key={row.id}>
      <h3>Şikâyet #{row.id}</h3><b>{row.reason_code}</b><p>{row.details}</p>
      <small>{row.target_user_id ? `Kullanıcı #${row.target_user_id}` : row.target_service_id ? `İlan #${row.target_service_id}` : `Mesaj #${row.target_message_id}`}</small>
      {row.status === "open" ? <div className="row">
        <button className="btn" disabled={busy} onClick={() => act(() => request(`/moderation/reports/${row.id}`, "PATCH", { status: "resolved" }))}>Çözüldü olarak işaretle</button>
        <button disabled={busy} onClick={() => act(() => request(`/moderation/reports/${row.id}`, "PATCH", { status: "dismissed" }))}>Kapat</button>
      </div> : <p>{row.status === "resolved" ? "Çözüldü" : "Kapatıldı"}</p>}
    </article>)}{data.length === 30 && <button onClick={() => setBefore(data.at(-1).id)}>Önceki kayıtlar</button>}</>}</Loaded>
  </section>;
}

export function BlockedUsers() {
  const { actor, request, version, busy, error, act } = useCommunityRequest();
  const { setBlocked } = useApp();
  const rows = useApiData(async () => Promise.all((await request("/blocks")).map(async (row) => ({ ...row, name: (await request(`/users/${row.blocked_id}`)).name }))), [actor, version]);
  return <section className="paper pad stack"><h1>Engellenen kullanıcılar</h1>{error && <p role="alert">{error}</p>}
    <Loaded result={rows} empty="Engellenen kullanıcı yok.">{(data) => data.map((row) => <div className="row between" key={row.blocked_id}><span>{row.name}</span><button disabled={busy} onClick={() => act(async () => {
      await request(`/blocks/${row.blocked_id}`, "DELETE"); setBlocked((old) => old.filter((id) => id !== row.blocked_id));
    })}>Engeli kaldır</button></div>)}</Loaded>
  </section>;
}
