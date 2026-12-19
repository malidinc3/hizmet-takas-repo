import React, { useState } from "react";
import { Images, Plus } from "lucide-react";
import CardActions from "./components/CardActions";
import { Modal, useApp } from "./common";
import { persistProfile } from "./services/listingService";
import { apiBase } from "./services/api";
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

export default function Portfolio() {
  const { profile, setProfile, setDialog } = useApp();
  const works = profile.portfolio ?? [];
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState("");
  function open(work, deleting = false) {
    setMessage("");
    setDraft(work);
    setError("");
    setRemove(deleting);
  }
  function close() {
    if (!busy) setDraft(null);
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
    const portfolio = remove
      ? works.filter((w) => w.id !== entry.id)
      : entry.id
        ? works.map((w) => (w.id === entry.id ? entry : w))
        : [{ ...entry, id: crypto.randomUUID() }, ...works];
    const next = { ...profile, portfolio };
    setBusy(true);
    try {
      if (apiBase) await saveProfileDetails(profile, { portfolio });
      else persistProfile(next);
    } catch {
      return setError(
        "Tarayıcıda yeterli alan yok. Daha küçük bir görsel dene.",
      );
    } finally {
      setBusy(false);
    }
    setProfile((old) => ({ ...old, portfolio }));
    setMessage(
      remove
        ? "Çalışma silindi."
        : entry.id
          ? "Çalışma güncellendi."
          : "Çalışma eklendi.",
    );
    close();
  }
  return (
    <section className="paper pad stack">
      {message && (
        <p className="save-notice" role="status">
          {message}
        </p>
      )}
      <div className="row between">
        <h2>Portföyüm</h2>
        <button
          className="btn"
          onClick={() => open({ title: "", description: "", image: "" })}
        >
          <Plus /> Çalışma ekle
        </button>
      </div>
      {apiBase && (
        <small>Çalışmalar bu tarayıcıda kendi profilinde saklanır.</small>
      )}
      {!works.length ? (
        <div className="center paper pad">
          <Images className="large" />
          <h3>İlk çalışmanı ekle</h3>
          <p>Bir görsel ve kısa bir açıklamayla yaptığın işi göster.</p>
        </div>
      ) : (
        <div className="grid">
          {works.map((work) => (
            <article className="stack portfolio-card paper" key={work.id}>
              <button
                style={{ width: "100%" }}
                onClick={() =>
                  setDialog({
                    title: work.title,
                    body: (
                      <>
                        <img src={work.image} alt={work.title} />
                        <p>{work.description}</p>
                      </>
                    ),
                  })
                }
              >
                <img className="cover" src={work.image} alt={work.title} />
              </button>
              <h3>{work.title}</h3>
              {work.service && <small>İlgili hizmet · {work.service}</small>}
              {work.description && <p>{work.description}</p>}
              <CardActions
                title={work.title}
                onEdit={() => open(work)}
                onDelete={() => open(work, true)}
              />
            </article>
          ))}
        </div>
      )}
      <small>
        Demo · Çalışmalar bu sekmede saklanır. Çıkış yaptığında veya sekmeyi
        kapattığında silinir.
      </small>
      {draft && (
        <Modal
          title={
            remove
              ? "Çalışmayı sil"
              : draft.id
                ? "Çalışmayı düzenle"
                : "Çalışma ekle"
          }
          close={close}
        >
          <form className="stack" onSubmit={save}>
            {remove ? (
              <p>“{draft.title}” portföyünden silinsin mi?</p>
            ) : (
              <>
                <label>
                  Çalışma adı
                  <input
                    required
                    maxLength={80}
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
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
              <button className="btn" disabled={busy}>
                {remove ? "Evet, sil" : "Kaydet"}
              </button>
              <button type="button" disabled={busy} onClick={close}>
                Vazgeç
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
