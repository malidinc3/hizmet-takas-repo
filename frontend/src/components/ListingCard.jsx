import React from "react";
export default function ListingCard({
  item,
  wanted,
  management = false,
  children,
}) {
  return (
    <article className="paper stack listing">
      <div className="row between listing-labels">
        <span className={wanted ? "pale-blue" : "soft-blue"}>
          {item.category || (wanted ? "İhtiyaç" : "Hizmet")}
        </span>
        {management && (
          <small
            className={
              "listing-state " + (item.active === false ? "inactive" : "")
            }
          >
            {item.category_status === "pending" ? "Onay bekliyor" : item.category_status === "rejected" ? "Kategori reddedildi" : item.active === false ? "Pasif" : "Aktif"}
          </small>
        )}
      </div>
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      {item.mode && (
        <div className="listing-info">
          <small>
            {wanted ? "Beklenen seviye" : "Deneyim"} · {item.level}
          </small>
          <small>Hizmet biçimi · {item.mode}</small>
          {wanted && <small>Öncelik · {item.priority}</small>}
        </div>
      )}
      {children}
    </article>
  );
}
