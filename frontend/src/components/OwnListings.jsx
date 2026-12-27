import React, { useState } from "react";
import { Modal, useApp } from "../common";
import CardActions from "./CardActions";
import { Plus, ArrowRight, Images } from "lucide-react";
import Portfolio from "../Portfolio";
import ListingFields from "./ListingFields";
import ListingCard from "./ListingCard";

import {
  emptyListing,
  validateListing,
  persistProfile,
  updateListings,
} from "../services/listingService";

const sections = [
  {
    name: "Sunulan hizmetler",
    kind: "offered",
    add: "Hizmet ekle",
    empty: "Henüz hizmet eklemedin.",
    hint: "Paylaşmak istediğin bir beceriyi ekleyerek başlayabilirsin.",
  },
  {
    name: "Aranan hizmetler",
    kind: "wanted",
    add: "İhtiyaç ekle",
    empty: "Henüz ihtiyaç eklemedin.",
    hint: "Destek almak istediğin konuyu ve tercihlerini belirt.",
  },
];
import { apiBase } from "../services/api";

function listingErrors(draft, wanted) {
  if (!apiBase) return validateListing(draft, wanted);
  return {
    ...(!draft.title.trim() && { title: "Hizmet adını yaz." }),
    ...(!draft.categoryId && (draft.newCategory?.trim().length ?? 0) < 2 && { category: "Bir kategori seç veya yeni kategori adı yaz." }),
    ...(!draft.description.trim() && { description: "Kısa bir açıklama yaz." }),
    ...((draft.newCategory?.trim() || draft.category_status === "pending") &&
      [...draft.description.trim()].length < 70 && { description: "Kategori onayı için en az 70 karakter yaz." }),
  };
}

function PortfolioPreview({ works, onOpen }) {
  if (!works.length) return null;
  return (
    <button className="portfolio-preview" onClick={onOpen}>
      <span>Portföy · {works.length} çalışma</span>
      <span className="portfolio-thumbnails">
        {works.slice(0, 3).map((work) => (
          <img key={work.id} src={work.image} alt="" loading="lazy" />
        ))}
        {works.length > 3 && (
          <span aria-hidden="true">+{works.length - 3}</span>
        )}
      </span>
    </button>
  );
}

export default function OwnListings({ wanted }) {
  const section = sections[wanted ? 1 : 0];
  const { profile, setProfile, setDialog, saveListing, setListingAvailability } = useApp();
  const { kind, add, empty, hint } = section;

  const list = profile[kind];
  const [portfolio, setPortfolio] = useState(null);
  const worksByService = new Map(list.map((item) => [item.id, []]));
  const unassigned = [];
  if (!wanted) {
    for (const work of profile.portfolio ?? []) {
      (worksByService.get(work.serviceId) ?? unassigned).push(work);
    }
  }
  const [editor, setEditor] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  function open(index, remove = false) {
    setMessage("");
    setFailure("");
    setErrors({});
    setEditor({
      index,
      remove,
      draft: index < 0 ? emptyListing() : { ...emptyListing(), ...list[index] },
    });
  }
  function close() {
    setEditor(null);
    setFailure("");
    setErrors({});
  }
  async function commit(index, item, success) {
    if (busy) return;
    setBusy(true);
    try {
      if (apiBase) await saveListing(kind, index, item);
      else {
        const next = updateListings(profile, kind, index, item);
        persistProfile(next);
        setProfile(next);
      }
    } catch (error) {
      setMessage("");
      setFailure(error.message);
      return;
    } finally {
      setBusy(false);
    }
    close();
    setMessage(success);
  }
  function submit(event) {
    event.preventDefault();
    const { index, remove, draft } = editor;
    if (remove) return commit(index, null, "Kayıt silindi.");
    const invalid = listingErrors(draft, wanted);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    commit(
      index,
      {
        ...draft,
        title: draft.title.trim(),
        description: draft.description.trim(),
      },
      index === -1
        ? wanted
          ? "İhtiyaç eklendi."
          : "Hizmet eklendi."
        : "Değişiklikler kaydedildi.",
    );
  }
  const title = editor?.remove
    ? wanted
      ? "İhtiyacı sil"
      : "Hizmeti sil"
    : editor?.index === -1
      ? add
      : wanted
        ? "İhtiyacı düzenle"
        : "Hizmeti düzenle";
  return (
    <>
      {message && (
        <p role="status" className="save-notice">
          {message}
        </p>
      )}
      {failure && !editor && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      <div className="row between own-tools">
        <small>Pasif kayıtları yalnızca sen görebilirsin.</small>
        <button className="btn" onClick={() => open(-1)}>
          <Plus />
          {add}
        </button>
      </div>
      {list.length ? (
        <>
          <div className="grid">
            {list.map((item, i) => (
              <ListingCard
                management
                key={item.id ?? i}
                item={item}
                wanted={wanted}
              >
                <CardActions
                  title={item.title}
                  onEdit={() => open(i)}
                  onDelete={() => open(i, true)}
                  active={item.active !== false}
                  onToggle={
                    apiBase
                      ? busy || ["pending", "rejected"].includes(item.category_status) ? undefined : async () => {
                          setBusy(true);
                          setFailure("");
                          try {
                            await setListingAvailability(kind, item);
                            setMessage(item.active === false ? "Kayıt aktif hale getirildi." : "Kayıt pasif hale getirildi.");
                          } catch (error) {
                            setFailure(error.message);
                          } finally { setBusy(false); }
                        }
                      : () =>
                          commit(
                            i,
                            { ...item, active: item.active === false },
                            item.active === false
                              ? "Kayıt aktif hale getirildi."
                              : "Kayıt pasif hale getirildi.",
                          )
                  }
                />
                {!wanted && (
                  <PortfolioPreview
                    works={worksByService.get(item.id)}
                    onOpen={() => setPortfolio({ item })}
                  />
                )}
                {!wanted && (
                  <div className="row between service-tools">
                    <button
                      className="btn"
                      onClick={() => setPortfolio({ item, adding: true })}
                    >
                      <Plus aria-hidden="true" /> Portföy ekle
                    </button>
                    <button
                      className="link"
                      onClick={() => setPortfolio({ item })}
                    >
                      Hizmeti incele <ArrowRight />
                    </button>
                  </div>
                )}
              </ListingCard>
            ))}
          </div>
        </>
      ) : (
        <section className="paper center pad">
          <h3>{empty}</h3>
          <p>{hint}</p>
        </section>
      )}
      {unassigned.length > 0 && (
        <button className="link" onClick={() => setPortfolio({})}>
          <Images /> Hizmete bağlanmamış çalışmalar ({unassigned.length})
        </button>
      )}
      {portfolio && (
        <Portfolio
          item={portfolio.item}
          adding={portfolio.adding}
          works={
            portfolio.item ? worksByService.get(portfolio.item.id) : unassigned
          }
          close={() => setPortfolio(null)}
          onSaved={setMessage}
        />
      )}
      {editor && (
        <Modal title={title} close={close}>
          <form noValidate className="stack" onSubmit={submit}>
            {editor.remove ? (
              <p>
                “{editor.draft.title}” kaydı silinsin mi? Bu işlem geri
                alınamaz.
              </p>
            ) : (
              <ListingFields
                management
                wanted={wanted}
                draft={editor.draft}
                errors={errors}
                set={(draft) => {
                  setEditor({ ...editor, draft });
                  if (Object.keys(errors).length)
                    setErrors(listingErrors(draft, wanted));
                }}
              />
            )}
            {failure && (
              <p className="error" role="alert">
                {failure}
              </p>
            )}
            <div className="row">
              <button
                type="submit"
                disabled={busy}
                className={editor.remove ? "btn danger-btn" : "btn"}
              >
                {editor.remove ? "Evet, sil" : "Kaydet"}
              </button>
              <button className="btn white" type="button" onClick={close}>
                Vazgeç
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
