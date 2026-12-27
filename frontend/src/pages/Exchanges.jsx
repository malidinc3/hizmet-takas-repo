import React, { useEffect, useState } from "react";
import { ArrowLeftRight, MessageCircle, RefreshCw, Send } from "lucide-react";
import { Avatar, Failure, Loading, Modal, useApp } from "../common";
import "./exchanges.css";
import { apiRequest } from "../services/api";
import { deliveryNames, fetchPerson, useApiData, useInboxRefresh } from "../services/community";

export function SwapForm({ profile, person, want, close, done }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await apiRequest(
        "/exchanges",
        "POST",
        {
          receiver_id: person.id,
          offered_service_id: Number(form.get("offered")),
          requested_service_id: Number(form.get("requested")),
          message: form.get("message").trim() || null,
          terms: "Karşılıklı hizmet takası",
        },
        profile.id,
      );
      done();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  const offered = profile.offered.filter((item) => item.active !== false);
  const preferred = offered.find((item) => item.title === want);
  return (
    <form className="stack" onSubmit={submit}>
      <p>{person.name}</p>
      <label>
        Sunacağın hizmet
        <select required name="offered" defaultValue={preferred?.id ?? ""}>
          <option value="">Hizmet seç</option>
          {offered.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      {!offered.length && (
        <a href="#/profil/ben">Önce bir hizmet ekle</a>
      )}
      <label>
        İstediğin hizmet
        <select required name="requested" defaultValue={person.listingId ?? ""}>
          <option value="">Hizmet seç</option>
          {person.offered.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Teklifine not ekle <textarea name="message" maxLength={1000} />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button
        className="btn"
        disabled={busy || !offered.length || !person.offered.length}
      >
        {busy ? "Teklif gönderiliyor…" : "Teklifi onayla"}
      </button>
      <button className="btn white" type="button" onClick={close}>
        Vazgeç
      </button>
    </form>
  );
}

const statusText = {
  pending: "Bekliyor",
  accepted: "Kabul edildi",
  rejected: "Reddedildi",
  cancelled: "İptal edildi",
  completed: "Tamamlandı",
};
const actionText = {
  accept: "Kabul et",
  reject: "Reddet",
  cancel: "İptal et",
  complete: "Tamamladım",
};

function ExchangeActions({ row, profile, update, busy, run }) {
  const sender = row.sender_id === profile.id;
  const confirmed = sender ? row.sender_confirmed : row.receiver_confirmed;
  const actions =
    row.status === "pending"
      ? sender
        ? ["cancel"]
        : ["accept", "reject"]
      : row.status === "accepted" && !confirmed
        ? ["complete"]
        : [];
  if (!actions.length) return null;
  return (
    <div className="row">
      {actions.map((action) => (
        <button key={action} className={action === "accept" || action === "complete" ? "btn" : "btn white"} disabled={busy}
          onClick={() => run(async () => {
            const result = await apiRequest(
              `/exchanges/${row.id}/${action}`, "POST", undefined, profile.id,
            );
            update(result);
          })}>
          {actionText[action]}
        </button>
      ))}
    </div>
  );
}

export function ExchangeMessageDialog({ id, close, version }) {
  const { profile } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState(null);
  const details = useApiData(
    () => apiRequest(`/exchanges/${id}/details`, "GET", undefined, profile.id),
    [id, profile.id, version], true,
  );
  const row = details.data && { ...details.data, ...decision };
  async function run(operation) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Takas #${id}`} close={close}>
      {details.error ? <Failure message={details.error} /> : !row ? <Loading /> : <>
        <p role="status">{statusText[row.status]}</p>
        {[row.offered, row.requested].map((listing, index) => (
          <section key={listing.id} className="soft-blue pad round">
            <small>{listing.owner} · {index === 0 ? "Teklif edilen" : "İstenen"}</small>
            <h3>{listing.title}</h3>
            <p>{listing.description}</p>
            <small>{deliveryNames[listing.delivery_mode]}{listing.city && ` · ${listing.city}`}</small>
          </section>
        ))}
        <p>{row.terms}</p>
        {row.message && <p>Teklif notu · {row.message}</p>}
        {error && <p role="alert" className="error">{error}</p>}
        {row.status === "pending" && row.receiver_id === profile.id && (
          <ExchangeActions row={row} profile={profile} update={setDecision} busy={busy} run={run} />
        )}
        <a className="link" href={`#/takaslar/${id}`}>Takaslarımda aç</a>
      </>}
    </Modal>
  );
}

function ExchangeCard({ row, profile, person, update }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [conversation, setConversation] = useState(null);
  const sender = row.sender_id === profile.id;
  const confirmed = sender ? row.sender_confirmed : row.receiver_confirmed;
  const title = (id) =>
    [...profile.offered, ...person.offered].find((item) => item.id === id)
      ?.title ?? `İlan #${id}`;

  async function run(operation) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="exchange-card paper stack">
      <div className="row between exchange-header">
        <a className="row" href={`#/profil/${person.id}`}>
          <Avatar p={person} size={44} />
          <div>{person.name}<small>{sender ? "Gönderdiğin teklif" : "Gelen teklif"}</small></div>
        </a>
        <b className="exchange-status" data-status={row.status}>{statusText[row.status]}</b>
      </div>
      <div className="exchange-pair">
        <div><small>{sender ? "Sen sunuyorsun" : "Karşı taraf sunuyor"}</small>
          <strong>{title(row.offered_service_id)}</strong></div>
        <ArrowLeftRight aria-hidden="true" />
        <div><small>{sender ? "Karşı taraf sunuyor" : "Sen sunuyorsun"}</small>
          <strong>{title(row.requested_service_id)}</strong></div>
      </div>
      {row.message && <p className="exchange-note">{row.message}</p>}
      {row.status === "accepted" && confirmed && (
        <p>Diğer kullanıcının onayı bekleniyor.</p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <ExchangeActions row={row} profile={profile} update={update} busy={busy} run={run} />
      <details className="exchange-message">
        <summary><MessageCircle size={18} /> Mesaj yaz</summary>
      <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const body = form.elements.body.value.trim();
        if (!body) return;
        run(async () => {
          const message = await apiRequest(
            `/exchanges/${row.id}/messages`, "POST", { body }, profile.id,
          );
          form.reset();
          setConversation(message.conversation_id);
        });
      }}>
        <label>
          Takas mesajı
          <textarea name="body" required maxLength={2000} readOnly={busy}
            placeholder={`${person.name} için bu takasa özel bir mesaj yaz…`}
            onChange={() => setConversation(null)} />
        </label>
        <div className="row">
          <button className="btn message-action" disabled={busy}>Mesaj gönder <Send size={16} /></button>
          {conversation && <a href={`#/mesajlar/${conversation}`} role="status">
            Mesaj gönderildi · Konuşmayı aç
          </a>}
        </div>
      </form>
      </details>
      {row.status === "completed" &&
        (reviewed ? (
          <p role="status">Değerlendirmen kaydedildi.</p>
        ) : (
          <details>
            <summary>Değerlendirme yaz</summary>
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                run(async () => {
                  await apiRequest(
                    `/exchanges/${row.id}/reviews`,
                    "POST",
                    {
                      rating: Number(form.get("rating")),
                      comment: form.get("comment").trim() || null,
                    },
                    profile.id,
                  );
                  setReviewed(true);
                });
              }}
            >
              <label>
                Puan{" "}
                <select name="rating" required defaultValue="">
                  <option value="">Puan seç</option>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <option key={rating}>{rating}</option>
                  ))}
                </select>
              </label>
              <label>
                Yorum <textarea name="comment" maxLength={1000} />
              </label>
              <button className="btn" disabled={busy}>
                Değerlendir
              </button>
            </form>
          </details>
        ))}
    </article>
  );
}

export function Exchanges({ id }) {
  const { profile } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  useInboxRefresh(profile.id, refresh);
  useEffect(() => {
    let current = true;
    setError("");
    apiRequest("/exchanges", "GET", undefined, profile.id)
      .then(async (rows) => {
        const ids = [
          ...new Set(
            rows.map((row) =>
              row.sender_id === profile.id ? row.receiver_id : row.sender_id,
            ),
          ),
        ];
        const people = await Promise.all(
          ids.map((id) => fetchPerson(id, undefined, false, profile.skills, { withAvatar: true })),
        );
        if (current)
          setData({
            rows,
            people: new Map(people.map((person) => [person.id, person])),
          });
      })
      .catch((failure) => {
        if (current) setError(failure.message);
      });
    return () => {
      current = false;
    };
  }, [profile.id, profile.skills, version]);
  return (
    <section className="exchange-list stack">
      <div className="row between">
        <h1>Takaslarım</h1>
        {id && <a href="#/takaslar">Tüm takaslar</a>}
        <button className="btn outline" onClick={() => refresh(version + 1)}>
          <RefreshCw size={16} /> Yenile
        </button>
      </div>
      {error ? (
        <Failure message={error} retry={() => refresh(version + 1)} />
      ) : !data ? (
        <Loading />
      ) : id && !data.rows.some((row) => String(row.id) === String(id)) ? (
        <p>Takas bulunamadı.</p>
      ) : !data.rows.length ? (
        <div className="paper pad stack">
          <p>Henüz takas teklifi yok.</p>
          <a className="btn outline" href="#/kesfet">Hizmetleri keşfet</a>
        </div>
      ) : (
        data.rows.filter((row) => !id || String(row.id) === String(id)).map((row) => (
          <ExchangeCard
            key={row.id}
            row={row}
            profile={profile}
            person={data.people.get(
              row.sender_id === profile.id ? row.receiver_id : row.sender_id,
            )}
            update={(next) =>
              setData((old) => ({
                ...old,
                rows: old.rows.map((item) =>
                  item.id === next.id ? next : item,
                ),
              }))
            }
          />
        ))
      )}
    </section>
  );
}
