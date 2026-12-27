import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useApp, Modal, Place, Select, Loading, Failure } from "../common";
import { modes } from "../data";
import { loadMatches } from "../services/matchingService";
import { persistProfile } from "../services/listingService";
import MatchCard from "../components/MatchCard";

function Preferences({ close, save }) {
  const { profile } = useApp();
  const [draft, set] = useState(profile);
  const [error, fail] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Modal title="Eşleşme tercihleri" close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await save(draft);
          } catch (err) {
            fail(err.message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <small>
          {apiBase
            ? "Bu tercihler tarayıcıda saklanır. Sunucu eşleşmeleri karşılıklı becerilere göre hesaplar."
            : "Konum ve hizmet biçimi değişiklikleri profilindeki kayıtlara da uygulanır. Yüz yüze öneriler için aynı ilde olman gerekir."}
        </small>
        <Place p={draft} set={set} />
        {["offered", "wanted"].map((kind, i) => (
          <div key={kind} className="stack">
            <div className="row between">
              <h3>{i ? "Aradıklarım" : "Sunduklarım"}</h3>
            </div>
            {!draft[kind].some((x) => x.active !== false) && (
              <small>Aktif kayıt yok.</small>
            )}
            {draft[kind].map(
              (item, j) =>
                item.active !== false && (
                  <Select
                    key={item.id ?? j}
                    label={item.title}
                    items={modes}
                    required
                    value={item.mode || ""}
                    onChange={(mode) =>
                      set({
                        ...draft,
                        [kind]: draft[kind].map((row, k) =>
                          k === j ? { ...row, mode } : row,
                        ),
                      })
                    }
                  />
                ),
            )}
          </div>
        ))}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="row">
          <button className="btn" disabled={saving}>
            Kaydet ve yenile
          </button>
          <button className="btn white" type="button" onClick={close}>
            Vazgeç
          </button>
        </div>
      </form>
      <a className="link" href="#/profil/ben">
        Hizmet ve ihtiyaçları yönet <ArrowRight />
      </a>
    </Modal>
  );
}

function EmptyMatches({ profile, preview, showPreview }) {
  const missingOffer = !profile.offered.some((x) => x.active !== false);
  const missingWant = !profile.wanted.some((x) => x.active !== false);
  const incomplete = missingOffer || missingWant;
  return (
    <section className="paper center pad match-empty">
      <h2>
        {preview
          ? "Gösterilecek örnek kalmadı"
          : incomplete
            ? "Eşleşmek için profilini tamamla"
            : "Şimdilik karşılıklı eşleşme yok"}
      </h2>
      {!preview && (
        <>
          <p>
            {incomplete
              ? "En az bir aktif hizmet ve bir aktif ihtiyaç ekle."
              : profile.hiddenMatches?.length
                ? "Şu an başka öneri yok. Gizlediğin önerileri geri getirebilirsin."
                : "Bu demoda hizmet adları iki yönde de eşleşmeli. Kayıtlarını ve hizmet biçimlerini kontrol edebilirsin."}
          </p>
          <div className="row">
            {missingOffer && (
              <a className="btn" href="#/profil/ben">
                Hizmet ekle <ArrowRight />
              </a>
            )}
            {missingWant && (
              <a className="btn message-action" href="#/profil/ben?tab=1">
                İhtiyaç ekle <ArrowRight />
              </a>
            )}
            {!incomplete && (
              <a className="btn" href="#/profil/ben">
                Kayıtlarımı düzenle
              </a>
            )}
          </div>
          <button className="link" onClick={showPreview}>
            <Sparkles />
            Örnek eşleşmeleri gör
          </button>
        </>
      )}
    </section>
  );
}

import { apiBase } from "../services/api";
import { fetchMatches } from "../services/community";
import { saveProfileDetails } from "../services/localProfileDetails";

export default function Matches() {
  const { profile, setProfile, blocked } = useApp();
  const [editing, edit] = useState(false);
  const [preview, setPreview] = useState(false);
  const [omitted, omit] = useState([]);
  const [version, update] = useState(0);
  const [rows, setRows] = useState([]);
  const [busy, loading] = useState(true);
  const [error, fail] = useState("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState("");
  useEffect(() => {
    let current = true;
    loading(true);
    fail("");
    (apiBase && !preview
      ? fetchMatches(profile)
      : loadMatches(
          apiBase ? { ...profile, hiddenMatches: [] } : profile,
          apiBase ? [] : blocked,
          preview,
        )
    )
      .then((data) => {
        if (!current) return;
        setRows(data);
        if (version) setNotice((old) => old || "Eşleşmeler yenilendi.");
      })
      .catch(() => {
        if (current)
          fail(
            version
              ? "Eşleşmeler yenilenemedi. Bağlantını kontrol et."
              : "Eşleşmeler yüklenemedi. Bağlantını kontrol et.",
          );
      })
      .finally(() => {
        if (current) loading(false);
      });
    return () => {
      current = false;
    };
  }, [profile, blocked, preview, version]);
  function refresh() {
    setNotice("");
    update((n) => n + 1);
  }
  function toggleExample() {
    update(0);
    setNotice("");
    setStorageError("");
    omit([]);
    setPreview(!preview);
  }
  const hidden = preview ? omitted : (profile.hiddenMatches ?? []);
  function changeHidden(ids) {
    try {
      if (preview) omit(ids);
      else {
        const next = { ...profile, hiddenMatches: ids };
        if (!apiBase) persistProfile(next);
        setProfile(next);
      }
      setNotice(
        ids.length ? "Öneri gizlendi." : "Gizlenen öneriler geri getirildi.",
      );
      setStorageError("");
    } catch (err) {
      setStorageError(err.message);
    }
  }
  const visible = rows.filter(
    (m) =>
      !hidden.includes(m.person.id) &&
      ((apiBase && preview) || !blocked.includes(m.person.id)),
  );
  return (
    <section className="matches stack">
      <div className="match-heading row between">
        <div>
          <h1>
            <Sparkles /> Eşleşmeler
          </h1>
          <p>Senin sunduğunu arayan, aradığını sunan kişiler.</p>
        </div>
        <div className="row">
          {!preview && (
            <button className="btn white" onClick={() => edit(true)}>
              <SlidersHorizontal />
              Tercihleri düzenle
            </button>
          )}
          <button className="btn" disabled={busy} onClick={refresh}>
            <RefreshCw className={busy ? "spin" : ""} />
            Eşleşmeleri yenile
          </button>
        </div>
      </div>
      <div className="match-note row between">
        <small>
          {apiBase
            ? "Öneriler, karşılıklı hizmet ve ihtiyaç ilanlarına göre hesaplanır."
            : "Demo · Yapay zekâ servisi bağlı değil. Örnek puanlar başarı garantisi vermez."}
        </small>
        {hidden.length > 0 && (
          <button className="link" onClick={() => changeHidden([])}>
            <Undo2 />
            Gizlenenleri geri getir
          </button>
        )}
      </div>
      {preview ? (
        <div className="soft-blue round row between reminder">
          <span>
            Örnek profil · Kendi kayıtların değişmedi. Teklif göndermek için
            kendi eşleşmelerine dön.
          </span>
          <button className="link" onClick={toggleExample}>
            Eşleşmelerime dön
          </button>
        </div>
      ) : (
        !apiBase &&
        (!profile.city || !profile.name?.trim()) && (
          <div className="paper round row between reminder">
            <p>
              {!profile.city
                ? "Yüz yüze öneriler için ilini belirt."
                : "Profiline adını ve soyadını ekle."}
            </p>
            <a className="link" href="#/basla">
              Profilimi tamamla <ArrowRight />
            </a>
          </div>
        )
      )}
      {storageError && (
        <p className="error" role="alert">
          {storageError}
        </p>
      )}
      {notice && !error && (
        <p className="save-notice" role="status">
          {notice}
        </p>
      )}
      {busy ? (
        <Loading />
      ) : error ? (
        <Failure message={error} retry={refresh} />
      ) : visible.length ? (
        visible.map((match) => (
          <MatchCard
            key={
              apiBase && !preview
                ? `${match.person.listingId}-${match.offer.id}`
                : match.person.id
            }
            preview={preview}
            match={match}
            hide={(id) => changeHidden([...hidden, id])}
          />
        ))
      ) : apiBase && !preview ? (
        <div className="paper pad stack">
          <h2>Henüz karşılıklı eşleşme yok</h2>
          <a className="link" href="#/profil/ben">
            Hizmet ve ihtiyaç ilanlarını düzenle
          </a>
          {!preview && (
            <button className="link" onClick={toggleExample}>
              Örnek eşleşmeleri gör
            </button>
          )}
        </div>
      ) : (
        <EmptyMatches
          profile={profile}
          preview={preview}
          showPreview={toggleExample}
        />
      )}
      {editing && (
        <Preferences
          close={() => edit(false)}
          save={async (draft) => {
            if (apiBase) {
              const { city, district } = draft;
              const listingDetails = { ...profile.listingDetails };
              for (const item of [...draft.offered, ...draft.wanted]) {
                listingDetails[item.id] = {
                  ...listingDetails[item.id],
                  mode: item.mode,
                };
              }
              await saveProfileDetails(profile, {
                city,
                district,
                listingDetails,
              });
              setProfile({ ...draft, listingDetails });
            } else {
              persistProfile(draft);
              setProfile(draft);
            }
            edit(false);
            setPreview(false);
            refresh();
            setNotice("Tercihler kaydedildi.");
          }}
        />
      )}
    </section>
  );
}
