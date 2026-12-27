import React, { useState } from "react";
import { Plus } from "lucide-react";
import CardActions from "./components/CardActions";
import { Modal, useApp } from "./common";
import { persistProfile } from "./services/listingService";
import { apiBase, apiRequest } from "./services/api";
import { saveProfileDetails } from "./services/localProfileDetails";

async function preview(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("En fazla 5 MB boyutunda JPG, PNG veya WebP görseli seç.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Görsel okunamadı. Başka bir dosya seç.");
  });
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.85);
  } finally {
    bitmap.close();
  }
}

export default function Portfolio({ item, works, adding, close, onSaved }) {
  const { profile, setProfile, setDialog } = useApp();
  const allWorks = profile.portfolio ?? [];
  const empty = { title: "", description: "", image: "", serviceId: item?.id };
  const [draft, setDraft] = useState(adding ? empty : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState("");
  function open(work, deleting = false) {
    setMessage("");
    setDraft(item ? work : { ...work, serviceId: null });
    setError("");
    setRemove(deleting);
  }
  function cancel() {
    if (busy) return;
    if (adding) close();
    else setDraft(null);
  }
  async function selectImage(event) {
    const file = event.target.files[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const image = await preview(file);
      setDraft((old) => ({ ...old, image }));
    } catch (err) {
      event.target.value = "";
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const entry = {
      ...draft,
      title: draft.title.trim(),
      description: draft.description.trim(),
    };
    if (!remove && (!entry.title || !entry.image))
      return setError("Çalışma adı ve görsel ekle.");
    if (!remove && entry.serviceId == null)
      return setError("Çalışmanın ait olduğu hizmeti seç.");
    let portfolio = remove
      ? allWorks.filter((w) => w.id !== entry.id)
      : entry.id
        ? allWorks.map((w) => (w.id === entry.id ? entry : w))
        : [{ ...entry, id: crypto.randomUUID() }, ...allWorks];
    const next = { ...profile, portfolio };
    setBusy(true);
    try {
      if (apiBase) {
        const remote = typeof entry.id === "number";
        if (remove && remote) await apiRequest(`/portfolio/${entry.id}`, "DELETE", undefined, profile.id);
        if (!remove) {
          const data = { title: entry.title, description: entry.description, service_id: Number(entry.serviceId) };
          const saved = await apiRequest(remote ? `/portfolio/${entry.id}` : "/portfolio", remote ? "PUT" : "POST", data, profile.id);
          let image = entry.image;
          try {
            if (image.startsWith("data:image/")) {
              const blob = await (await fetch(image)).blob();
              await apiRequest(`/portfolio/${saved.id}/image`, "PUT", blob, profile.id);
              image = `${apiBase}/portfolio/${saved.id}/image?v=${Date.now()}`;
            }
          } catch (failure) {
            if (!remote) await apiRequest(`/portfolio/${saved.id}`, "DELETE", undefined, profile.id).catch(() => {});
            throw failure;
          }
          portfolio = [{ ...entry, id: saved.id, image }, ...allWorks.filter((work) => work.id !== entry.id)];
        }
        await saveProfileDetails(profile, { portfolio: portfolio.filter((work) => typeof work.id !== "number") }).catch(() => {});
      } else persistProfile(next);
    } catch (failure) {
      return setError(failure.message);
    } finally {
      setBusy(false);
    }
    setProfile((old) => ({ ...old, portfolio }));
    const notice = remove
      ? "Çalışma silindi."
      : entry.id
        ? "Çalışma güncellendi."
        : "Çalışma eklendi.";
    if (adding || (!item && works.length === 1)) {
      onSaved(notice);
      close();
    } else {
      setMessage(notice);
      setDraft(null);
    }
  }
  if (!draft)
    return (
      <Modal
        title={item?.title ?? "Hizmete bağlanmamış çalışmalar"}
        close={close}
      >
        {item ? (
          <>
            <p>{item.description}</p>
            <small>
              {[item.category, item.level, item.mode]
                .filter(Boolean)
                .join(" · ")}
            </small>
            <div className="row between">
              <h3>Portföy ({works.length})</h3>
              <button className="link" onClick={() => open(empty)}>
                <Plus /> Portföy ekle
              </button>
            </div>
          </>
        ) : (
          <p>
            {profile.offered.length
              ? "Çalışmayı bir hizmete bağlamak için üç noktadan Düzenle’yi seç."
              : "Çalışmalarını bağlamak için önce Hizmetler bölümünde bir hizmet ekle."}
          </p>
        )}
        {message && (
          <p role="status" className="save-notice">
            {message}
          </p>
        )}
        {!works.length && <p>Bu hizmete henüz çalışma eklenmedi.</p>}
        {works.map((work) => (
          <article className="stack portfolio-card paper" key={work.id}>
            <button
              style={{ width: "100%" }}
              onClick={() =>
                setDialog({
                  title: work.title,
                  body: (
                    <>
                      <img
                        className="portfolio-full"
                        src={work.image}
                        alt={work.title}
                      />
                      <p>{work.description}</p>
                    </>
                  ),
                })
              }
            >
              {work.image
                ? <img className="cover" src={work.image} alt={work.title} loading="lazy" width={480} height={320} />
                : <span>Çalışmayı incele</span>}
            </button>
            <h3>{work.title}</h3>
            {work.description && <p>{work.description}</p>}
            <CardActions
              title={work.title}
              onEdit={() => open(work)}
              onDelete={() => open(work, true)}
            />
          </article>
        ))}
      </Modal>
    );
  return (
    <Modal
      title={
        remove
          ? "Çalışmayı sil"
          : draft.id
            ? "Çalışmayı düzenle"
            : "Portföy ekle"
      }
      close={cancel}
    >
      <form className="stack" onSubmit={save}>
        {remove ? (
          <p>“{draft.title}” portföyünden silinsin mi?</p>
        ) : (
          <>
            {item ? (
              <strong>{item.title}</strong>
            ) : (
              <label>
                İlgili hizmet
                <select
                  required
                  value={draft.serviceId ?? ""}
                  onChange={(e) => {
                    const selected = profile.offered.find(
                      (row) => String(row.id) === e.target.value,
                    );
                    setDraft({ ...draft, serviceId: selected?.id });
                  }}
                >
                  <option value="">Hizmet seç</option>
                  {profile.offered.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Çalışma adı
              <input
                required
                maxLength={80}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Görsel
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={selectImage}
              />
            </label>
            <small>JPG, PNG veya WebP · En fazla 5 MB</small>
            <small>
              {apiBase
                ? "Çalışmalar yalnızca bu tarayıcıda hesabına kaydedilir."
                : "Demo çalışmaları bu sekmede saklanır ve çıkışta silinir."}
            </small>
            {busy ? (
              <p role="status">Görsel hazırlanıyor…</p>
            ) : (
              draft.image && (
                <img
                  className="round"
                  style={{ maxHeight: 200, objectFit: "contain" }}
                  src={draft.image}
                  alt="Görsel ön izlemesi"
                />
              )
            )}
            <label>
              Açıklama (isteğe bağlı)
              <textarea
                maxLength={500}
                value={draft.description}
                onChange={(e) =>
                  setDraft({ ...draft, description: e.target.value })
                }
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="row">
          <button className={remove ? "btn danger-btn" : "btn"} disabled={busy}>
            {remove ? "Evet, sil" : "Kaydet"}
          </button>
          <button className="btn white" type="button" disabled={busy} onClick={cancel}>
            Vazgeç
          </button>
        </div>
      </form>
    </Modal>
  );
}
