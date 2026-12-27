import React, { useContext, createContext, useEffect, useRef, useId } from "react";
import {
  ArrowLeftRight,
  Star,
  MapPin,
  X,
  LoaderCircle,
  CloudOff,
} from "lucide-react";
import { cities, locationText } from "./data";
import { apiBase, modeLink } from "./services/api";
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
export function Avatar({ p, size = 72 }) {
  return p.image ? (
    <img
      className="avatar"
      width={size}
      height={size}
      alt={p.name}
      src={p.image}
    />
  ) : (
    <span className="avatar" style={{ width: size, height: size }}>
      {p.name
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function Brand() {
  return (
    <a className="brand" href="#/">
      <ArrowLeftRight strokeWidth={2.6} /> Hizmet Takası
    </a>
  );
}
export function Select({
  label,
  items,
  value,
  onChange,
  all = "",
  required = false,
  disabled = false,
}) {
  return (
    <label>
      {label}
      <select
        disabled={disabled}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{all || "Seçiniz"}</option>
        {items.map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
    </label>
  );
}
export function Place({ p, set, cityOptions, districtOptions, districtStatus }) {
  return (
    <div className="two">
      <Select
        label="İl"
        items={cityOptions ?? Object.keys(cities)}
        value={p.city || ""}
        onChange={(city) => set({ ...p, city, district: "" })}
      />
      <Select
        label="İlçe"
        disabled={!p.city || Boolean(districtStatus)}
        all={districtStatus}
        value={p.district || ""}
        items={districtOptions ?? cities[p.city] ?? []}
        onChange={(district) => set({ ...p, district })}
      />
    </div>
  );
}
export function Modal({ title, children, close, side = false }) {
  const ref = useRef();
  const headingId = useId();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      className={side ? "drawer" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack pad">
        <div className="row between">
          <h2 id={headingId}>{title}</h2>
          <button aria-label="Kapat" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Loading() {
  return (
    <div className="center pad" role="status">
      <LoaderCircle className="spin" /> Yükleniyor…
    </div>
  );
}
export function Failure({ message, retry }) {
  return (
    <section className="paper pad center">
      <CloudOff className="large" />
      <h2>{message}</h2>
      {retry && (
        <button className="btn" onClick={retry}>
          Tekrar dene
        </button>
      )}
    </section>
  );
}
export function PersonCard({ p, service = false, compact = false }) {
  const { action } = useApp();
  const path = service
    ? `/hizmet/${p.id}${p.listingId ? `?service=${p.listingId}` : ""}`
    : `/profil/${p.id}`;
  const example = apiBase && !p.remote;
  const href = example ? modeLink(path) : `#${path}`;
  return (
    <article className="paper person stack">
      <Avatar p={p} />
      <div>
        <h3>{p.name}</h3>
        <small>
          <MapPin />
          {locationText(p) || "Konum belirtilmedi"}
          {p.rating != null && (
            <>
              {" "}
              · <Star />
              {p.rating}/5
            </>
          )}
        </small>
      </div>
      {!compact && <p>{service ? p.description : p.bio}</p>}
      <div className="tags">
        <span className="soft-blue">Sunuyor · {p.title}</span>
        {p.wants[0] && <span className="pale-blue">Arıyor · {p.wants[0]}</span>}
      </div>
      {!p.remote && (
        <small>
          {p.mode}
          {!compact && (service ? " · " + p.level : " · " + p.swaps + " takas")}
        </small>
      )}
      <div className="row">
        <a className="btn outline" href={href}>
          {service ? "Hizmeti incele" : "Profili incele"}
        </a>
        {!compact && !service && (
          <button className="btn message-action" onClick={() => example ? location.assign(href) : action("Mesaj gönder", p)}>
            Mesaj gönder
          </button>
        )}
      </div>
    </article>
  );
}
export function useShare() {
  const { notify, profile } = useApp();
  return async () => {
    const own = location.hash.split("?")[0] === "#/profil/ben";
    if (own && !profile.remote)
      return notify(
        "Demo profilin yalnızca bu sekmede kayıtlı. Paylaşılabilir profil bağlantısı henüz yok.",
        "Profili paylaş",
      );
    const link = own
      ? `${location.origin}${location.pathname}#/profil/${profile.id}`
      : location.href;
    try {
      await navigator.clipboard.writeText(link);
      notify("Bağlantı kopyalandı");
    } catch {
      notify(link);
    }
  };
}
