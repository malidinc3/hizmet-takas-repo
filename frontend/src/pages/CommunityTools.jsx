import React, { useState } from "react";
import { Failure, Loading, useApp } from "../common";
import { apiRequest } from "../services/api";
import { useApiData, useInboxRefresh } from "../services/community";
import { go } from "../data";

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

export function Messages({ id }) {
  const { actor, request, version, refresh, busy, error, act } = useCommunityRequest();
  useInboxRefresh(actor, refresh);
  const [message, setMessage] = useState("");
  const [before, setBefore] = useState(null);
  const conversations = useApiData(async () => {
    const rows = await request("/conversations");
    return Promise.all(rows.map(async (row) => {
      const other = row.user_a_id === actor ? row.user_b_id : row.user_a_id;
      const person = await request(`/users/${other}`);
      return { ...row, name: person.name };
    }));
  }, [actor, version]);
  const messages = useApiData(() => id ? request(`/conversations/${id}/messages${before ? `?before_id=${before}` : ""}`) : Promise.resolve([]), [id, actor, version, before]);
  return <section className="paper pad stack"><div className="row between"><h1>Mesajlar</h1><button onClick={() => refresh((n) => n + 1)}>Yenile</button></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="two"><div className="stack"><Loaded result={conversations} empty="Henüz konuşman yok. Bir profilden mesaj gönderebilirsin.">{(rows) => rows.map((row) => <a className="btn outline" key={row.id} href={`#/mesajlar/${row.id}`}>{row.name}</a>)}</Loaded></div>
    {id && <div className="stack">
      <Loaded result={messages} empty="Bu konuşmada henüz mesaj yok.">{(rows) => <>
        {rows.length === 30 && <button className="link" onClick={() => setBefore(rows.at(-1).id)}>Eski mesajlar</button>}
        {before && <button className="link" onClick={() => setBefore(null)}>Yeni mesajlar</button>}
        {[...rows].reverse().map((row) => <article key={row.id} className={`${row.sender_id === actor ? "mint" : "lilac"} pad round`}><p>{row.body}</p><small>{new Date(row.created_at).toLocaleString("tr-TR")}</small></article>)}
      </>}</Loaded>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); act(async () => {
        await request(`/conversations/${id}/messages`, "POST", { body: message }); setMessage(""); setBefore(null);
      }); }}><label>Mesaj<textarea required maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} /></label><button className="btn" disabled={busy || !message.trim()}>Gönder</button></form>
    </div>}</div>
  </section>;
}

const noticeText = { message: "Yeni mesaj", exchange_pending: "Yeni takas teklifi", exchange_accepted: "Takas teklifi kabul edildi", exchange_rejected: "Takas teklifi reddedildi", exchange_cancelled: "Takas teklifi iptal edildi", exchange_completed: "Takas tamamlandı" };
export function Notifications() {
  const { actor, request, version, refresh, busy, error, act } = useCommunityRequest();
  useInboxRefresh(actor, refresh);
  const [before, setBefore] = useState(null);
  const notices = useApiData(() => request(`/notifications${before ? `?before_id=${before}` : ""}`), [actor, version, before]);
  return <section className="paper pad stack"><div className="row between"><h1>Bildirimler</h1><button onClick={() => refresh((n) => n + 1)}>Yenile</button></div>
    {error && <p className="error" role="alert">{error}</p>}
    <Loaded result={notices} empty="Henüz bildirimin yok.">{(rows) => <>
      {rows.map((row) => <article key={row.id} className="mint pad round row between"><div><a href={row.message_id ? `#/mesajlar${row.conversation_id ? `/${row.conversation_id}` : ""}` : "#/takaslar"}>{noticeText[row.kind] || row.kind}</a><p><small>{new Date(row.created_at).toLocaleString("tr-TR")}</small></p></div>
        {!row.read_at && <button disabled={busy} onClick={() => act(() => request(`/notifications/${row.id}/read`, "PATCH"))}>Okundu olarak işaretle</button>}</article>)}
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
