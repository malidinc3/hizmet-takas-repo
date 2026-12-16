import React, { useState, useEffect } from "react";
import {
  Search,
  X,
  SlidersHorizontal,
  GraduationCap,
  Palette,
  Monitor,
  Languages,
  Music,
  Leaf,
  Camera,
  Users,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { categories, people, photo, modes, levels, normalize } from "./data";
import { PersonCard, Modal, useApp, Select, Place, Loading } from "./common";
const icons = [
  GraduationCap,
  Palette,
  Monitor,
  Languages,
  Music,
  Leaf,
  Camera,
  Users,
];
const orders = [
  "En yeni",
  "En yüksek puan",
  "En çok tamamlanan takas",
  "A–Z",
  "Aynı şehirdekiler önce",
];
export default function Discover({ query }) {
  const { blocked, profile } = useApp();
  const [q, search] = useState(""),
    [cat, setCat] = useState(query.has("cat") ? Number(query.get("cat")) : -1),
    [filter, apply] = useState({}),
    [draft, setDraft] = useState(null),
    [users, switchTab] = useState(query.has("people")),
    [sort, order] = useState(orders[0]),
    [page, setPage] = useState(1),
    [focus, setFocus] = useState(false),
    [loading, load] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => load(false), 180);
    return () => clearTimeout(id);
  }, []);
  const list = people.filter(
    (p) =>
      !blocked.includes(p.id) &&
      (cat === -1 || cat === p.cat) &&
      normalize(
        [p.name, p.title, p.description, categories[p.cat], ...p.wants].join(
          " ",
        ),
      ).includes(normalize(q)) &&
      Object.entries(filter).every(
        ([k, v]) =>
          !v ||
          (k === "rating"
            ? p.rating >= Number(v)
            : p[k] === v || (k === "mode" && p.mode === modes[2])),
      ),
  );
  const compare = [
    (a, b) => b.id - a.id,
    (a, b) => b.rating - a.rating,
    (a, b) => b.swaps - a.swaps,
    (a, b) => a.name.localeCompare(b.name, "tr"),
    (a, b) => Number(b.city === profile.city) - Number(a.city === profile.city),
  ];
  list.sort(compare[orders.indexOf(sort)]);
  const clear = () => {
    apply({});
    setCat(-1);
    search("");
    setPage(1);
  };
  function find(s) {
    search(s);
    setPage(1);
  }
  return (
    <>
      <section className="searchHero mint round">
        <div className="stack pad">
          <h1>Aradığın yetenek, belki de çok yakınında.</h1>
          <div className="search">
            <Search />
            <input
              maxLength={100}
              aria-label="Hizmet veya kişi ara"
              value={q}
              placeholder="Hizmet veya kişi ara"
              onChange={(e) => find(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              onKeyDown={(e) => {
                if (["Enter", "Escape"].includes(e.key)) e.target.blur();
              }}
            />
            {q && (
              <button
                className="icon"
                aria-label="Aramayı temizle"
                onClick={() => find("")}
              >
                <X />
              </button>
            )}
            {focus && q && list.length > 0 && (
              <div className="suggest paper stack">
                {list.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      find(users ? p.name : p.title);
                      setFocus(false);
                    }}
                  >
                    {p.title} · {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="row">
            <b>Popüler</b>
            {["İngilizce", "Logo", "Gitar"].map((t) => (
              <button
                key={t}
                className="link"
                onClick={() => {
                  clear();
                  find(t);
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <img src={photo(7)} className="fill" alt="" />
      </section>
      <div className="block stack">
        <h2>Kategorileri keşfet.</h2>
        <div className="scroll">
          {["Tümü", ...categories].map((n, i) => {
            const Icon = icons[i - 1];
            return (
              <button
                className={"btn " + (cat === i - 1 ? "" : "white")}
                key={n}
                onClick={() => {
                  setCat(i - 1);
                  setPage(1);
                }}
              >
                {Icon && <Icon />}
                {n}
              </button>
            );
          })}
        </div>
      </div>
      <section className="stack block">
        <div className="row between">
          <div className="row">
            {["Hizmetler", "Kişiler"].map((t, i) => (
              <button
                className={users === !!i ? "tab active" : "tab"}
                key={t}
                onClick={() => {
                  switchTab(!!i);
                  setPage(1);
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="row">
            <button className="btn outline" onClick={() => setDraft(filter)}>
              <SlidersHorizontal /> Filtreler
            </button>
            <select
              aria-label="Sıralama"
              value={sort}
              onChange={(e) => {
                order(e.target.value);
                setPage(1);
              }}
            >
              {orders.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        {sort === orders[4] && !profile.city && (
          <p>Şehir önceliği için profiline il ekle.</p>
        )}
        <div className="row">
          {list.length} sonuç
          {Object.entries(filter).map(
            ([k, v]) =>
              v && (
                <button
                  className="badge"
                  key={k}
                  onClick={() => {
                    apply({
                      ...filter,
                      [k]: "",
                      ...(k === "city" ? { district: "" } : {}),
                    });
                    setPage(1);
                  }}
                >
                  {k === "rating" ? "En az " : ""}
                  {v}
                  <X />
                </button>
              ),
          )}
        </div>
        {loading ? (
          <Loading />
        ) : !list.length ? (
          <div className="paper center pad">
            <h2>Sonuç bulunamadı</h2>
            <p>“Gitar” veya “Tasarım” aramayı dene.</p>
            <button className="btn" onClick={clear}>
              Filtreleri temizle
            </button>
          </div>
        ) : (
          <>
            <div className="grid">
              {list.slice((page - 1) * 12, page * 12).map((p) => (
                <PersonCard key={p.id} p={p} service={!users} />
              ))}
            </div>
            <div className="row pages">
              {Array.from(
                { length: Math.ceil(list.length / 12) + 2 },
                (_, i) => {
                  const last = i === Math.ceil(list.length / 12) + 1,
                    target = !i ? page - 1 : last ? page + 1 : i;
                  return (
                    <button
                      key={i}
                      className={"icon " + (page === i ? "selected" : "")}
                      disabled={
                        target < 1 || target > Math.ceil(list.length / 12)
                      }
                      aria-label={!i ? "Önceki" : last ? "Sonraki" : String(i)}
                      onClick={(e) => {
                        setPage(target);
                        e.currentTarget.closest("section").scrollIntoView();
                      }}
                    >
                      {!i ? <ChevronLeft /> : last ? <ChevronRight /> : i}
                    </button>
                  );
                },
              )}
            </div>
          </>
        )}
      </section>
      {draft && (
        <Modal side title="Filtreler" close={() => setDraft(null)}>
          <Place p={draft} set={setDraft} />
          {["mode", "level", "rating"].map((k, i) => (
            <Select
              key={k}
              label={["Hizmet biçimi", "Deneyim seviyesi", "Minimum puan"][i]}
              items={[modes, levels, [3, 4, 4.5, 5]][i]}
              value={draft[k] || ""}
              all="Tümü"
              onChange={(v) => setDraft({ ...draft, [k]: v })}
            />
          ))}
          <button
            className="btn"
            onClick={() => {
              apply(draft);
              setDraft(null);
              setPage(1);
            }}
          >
            Sonuçları göster
          </button>
          <button onClick={() => setDraft({})}>Filtreleri temizle</button>
        </Modal>
      )}
    </>
  );
}
