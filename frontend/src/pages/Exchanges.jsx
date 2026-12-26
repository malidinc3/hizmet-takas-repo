import React, { useEffect, useState } from "react";
import { Failure, Loading, useApp } from "../common";
import { apiRequest } from "../services/api";
import { fetchPerson, useInboxRefresh } from "../services/community";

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
      <button type="button" onClick={close}>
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

function ExchangeCard({ row, profile, person, update }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewed, setReviewed] = useState(false);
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
    <article className="mint pad round stack">
      <div className="row between">
        <a href={`#/profil/${person.id}`}>{person.name}</a>
        <b>{statusText[row.status]}</b>
      </div>
      <p>
        {title(row.offered_service_id)} ⇄ {title(row.requested_service_id)}
      </p>
      {row.message && <p>{row.message}</p>}
      {row.status === "accepted" && confirmed && (
        <p>Diğer kullanıcının onayı bekleniyor.</p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {actions.length > 0 && (
        <div className="row">
          {actions.map((action) => (
            <button
              key={action}
              className="btn outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  update(
                    await apiRequest(
                      `/exchanges/${row.id}/${action}`,
                      "POST",
                      undefined,
                      profile.id,
                    ),
                  );
                })
              }
            >
              {actionText[action]}
            </button>
          ))}
        </div>
      )}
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

export function Exchanges() {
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
          ids.map((id) => fetchPerson(id, undefined, false, profile.skills)),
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
    <section className="paper pad stack">
      <div className="row between">
        <h1>Takaslarım</h1>
        <button className="btn outline" onClick={() => refresh(version + 1)}>
          Yenile
        </button>
      </div>
      {error ? (
        <Failure message={error} retry={() => refresh(version + 1)} />
      ) : !data ? (
        <Loading />
      ) : !data.rows.length ? (
        <p>Henüz takas teklifi yok.</p>
      ) : (
        data.rows.map((row) => (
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
      <a className="btn" href="#/profil/ben">
        Hizmetlerimi düzenle
      </a>
      <a href="#/kesfet">Keşfet</a>
    </section>
  );
}
