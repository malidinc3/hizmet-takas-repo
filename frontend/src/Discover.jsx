import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  X,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { categories, people, modes, levels, normalize } from "./data";
import HeroVideo from "./components/HeroVideo";
import {
  PersonCard,
  Modal,
  useApp,
  Select,
  Place,
  Loading,
  Failure,
} from "./common";
import { apiBase } from "./services/api";
import { fetchSkills, searchCommunity, useApiData } from "./services/community";
import { buildCatalog } from "./discoverCatalog";
import {
  CategorySlider,
  ServiceDirectory,
  serviceLink,
} from "./ServiceDirectory";
import "./discover.css";

const orders = [
  "En yeni",
  "En yüksek puan",
  "En çok tamamlanan takas",
  "A–Z",
  "Aynı şehirdekiler önce",
];
const filterFields = ["city", "district", "mode", "level", "rating"];
const searchExamples = [
  "Logo Tasarımı",
  "Gitar Eğitimi",
  "Python Programlama",
  "Köpek Eğitimi",
];
const searchLabel = "Hizmet veya kişi ara";

function SearchInput({ value, onFocus, ...props }) {
  const [focused, setFocused] = useState(false);
  const [hint, setHint] = useState(searchLabel);
  const idle = !focused && !value;

  useEffect(() => {
    if (!idle) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer;
    function start() {
      clearTimeout(timer);
      setHint(searchLabel);
      if (motion.matches) return;
      let index = 0;
      let length = 0;
      let deleting = false;
      function tick() {
        const example = searchExamples[index];
        length += deleting ? -1 : 1;
        setHint(example.slice(0, length));
        if (length === example.length) {
          deleting = true;
          timer = setTimeout(tick, 1500);
        } else if (length === 0) {
          deleting = false;
          index = (index + 1) % searchExamples.length;
          timer = setTimeout(tick, 350);
        } else {
          timer = setTimeout(tick, deleting ? 50 : 105);
        }
      }
      timer = setTimeout(tick, 900);
    }
    start();
    motion.addEventListener("change", start);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", start);
    };
  }, [idle]);

  return (
    <input
      {...props}
      value={value}
      aria-label={searchLabel}
      placeholder={idle ? hint : searchLabel}
      onFocus={(event) => {
        setFocused(true);
        onFocus(event);
      }}
      onBlur={() => setFocused(false)}
    />
  );
}

export default function Discover({ query }) {
  const { blocked, profile } = useApp();
  const skills = useApiData(fetchSkills, []);
  const catalog = useMemo(() => buildCatalog(skills.data), [skills.data]);
  const panel = useRef(null);
  const initialQuery = query.get("q")?.slice(0, 100) || "";
  const [q, search] = useState(initialQuery),
    [categoryId, setCat] = useState(
      query.has("cat") ? Number(query.get("cat")) : -1,
    ),
    [serviceId, setService] = useState(query.get("service")),
    [filter, apply] = useState(() =>
      apiBase
        ? {}
        : Object.fromEntries(
            filterFields.map((key) => [key, query.get(key) || ""]),
          ),
    ),
    [draft, setDraft] = useState(null),
    [sort, order] = useState(orders[0]),
    [page, setPage] = useState(1),
    [focus, setFocus] = useState(false),
    [searchText, setSearchText] = useState(initialQuery);
  const service = catalog.services.find((s) => s.id === serviceId);
  const category = catalog.categories.find((c) => c.id === categoryId);
  const cat = category?.id ?? -1;
  const term = normalize(q);
  const results = Boolean(
    service || term || Object.values(filter).some(Boolean),
  );
  useEffect(() => {
    if (service) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    }
  }, [service]);
  useEffect(() => {
    if (!apiBase) return;
    const timer = setTimeout(() => setSearchText(q), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const remote = useApiData(
    () =>
      results && skills.data
        ? searchCommunity(searchText, {
            catalog: skills.data,
            matches: service
              ? (row) => catalog.serviceFor(row) === service
              : undefined,
          })
        : Promise.resolve([]),
    [results, searchText, service, skills.data],
  );
  const pending = apiBase && (!skills.data || !remote.data || q !== searchText);
  const list = (apiBase ? (remote.data ?? []) : people).filter((p) => {
    const offered = catalog.serviceFor(p);
    return (
      !blocked.includes(p.id) &&
      (!service || offered === service) &&
      (cat === -1 ||
        (offered ? offered.categoryIds.includes(cat) : p.cat === cat)) &&
      (apiBase ||
        normalize(
          [
            p.name,
            p.title,
            p.description,
            categories[p.cat],
            offered?.name,
            ...(offered?.aliases ?? []),
            ...catalog.categories
              .filter((c) => offered?.categoryIds.includes(c.id))
              .map((c) => c.name),
            ...p.wants,
          ].join(" "),
        ).includes(term)) &&
      Object.entries(filter).every(
        ([k, v]) =>
          !v ||
          (k === "rating"
            ? p.rating >= Number(v)
            : p[k] === v || (k === "mode" && p.mode === modes[2])),
      )
    );
  });
  const compare = [
    (a, b) => (b.listingId ?? b.id) - (a.listingId ?? a.id),
    (a, b) => b.rating - a.rating,
    (a, b) => b.swaps - a.swaps,
    (a, b) => a.name.localeCompare(b.name, "tr"),
    (a, b) => Number(b.city === profile.city) - Number(a.city === profile.city),
  ];
  list.sort(compare[orders.indexOf(sort)]);
  const clear = (id = -1) => {
    setService(null);
    apply({});
    setCat(id);
    order(orders[0]);
    search("");
    setPage(1);
  };
  function chooseCategory(id) {
    clear(id);
    if (query.has("service")) location.hash = "/kesfet?cat=" + id;
  }
  function find(s) {
    setService(null);
    search(s);
    setPage(1);
  }
  const exactService = catalog.findByName(term);
  const suggestions = [
    ...catalog.categories
      .filter((c) => normalize(c.name).includes(term))
      .map((c) => ({ name: c.name, category: c })),
    ...catalog.services
      .filter((s) =>
        [s.name, ...s.aliases].some((name) => normalize(name).includes(term)),
      )
      .sort((a, b) => Number(b === exactService) - Number(a === exactService))
      .map((s) => ({
        name: s.name,
        service: s,
        categoryId: s.categoryIds.includes(cat) ? cat : s.categoryIds[0],
      })),
  ].slice(0, 6);
  return (
    <div className="discover">
      <section className="searchHero">
        <div className="search-video lilac">
          <HeroVideo src="/discover-hero.mp4" />
        </div>
        <div className="stack">
          <h1>Aradığın yetenek, belki de çok yakınında.</h1>
          <div
            className="search"
            role="search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setFocus(false);
            }}
          >
            <Search />
            <SearchInput
              maxLength={100}
              value={q}
              onChange={(e) => {
                find(e.target.value);
                setFocus(true);
              }}
              onFocus={() => setFocus(true)}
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
            {focus && term && (suggestions.length > 0 || list.length > 0) && (
              <div className="suggest paper stack">
                {suggestions.map((item) =>
                  item.service ? (
                    <a
                      key={item.service.id}
                      href={serviceLink(item.service, item.categoryId)}
                      onClick={() => {
                        if (item.service.id === query.get("service")) {
                          clear(item.categoryId);
                          setService(item.service.id);
                          setFocus(false);
                        }
                      }}
                    >
                      {item.name}
                    </a>
                  ) : (
                    <button
                      key={item.category.id}
                      onClick={() => {
                        chooseCategory(item.category.id);
                        setFocus(false);
                      }}
                    >
                      {item.name} · Kategori
                    </button>
                  ),
                )}
                {list.slice(0, 4).map((p) => (
                  <button
                    key={p.listingId ?? p.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      find(p.title);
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
      </section>
      <CategorySlider
        categories={catalog.categories}
        active={cat}
        choose={chooseCategory}
      />
      <section
        className="stack block directory-panel"
        ref={panel}
        tabIndex={service ? -1 : undefined}
      >
        {service && (
          <div className="stack result-heading">
            <a className="link" href={"#/kesfet?cat=" + cat}>
              <ChevronLeft /> Geri dön
            </a>
            <h2>
              {category?.name} &gt; {service.name}
            </h2>
            <p>{service.name} hizmeti sunan kullanıcılar</p>
          </div>
        )}
        {results && (
          <div className="row" style={{ alignSelf: "flex-end" }}>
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
        )}
        {!results ? (
          <>
            {skills.error && <Failure message={skills.error} />}
            <ServiceDirectory categories={catalog.categories} active={cat} />
          </>
        ) : (
          <>
            {sort === orders[4] && !profile.city && (
              <p>Şehir önceliği için profiline il ekle.</p>
            )}
            <div className="row">
              {!pending && !remote.error && <span>{list.length} sonuç</span>}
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
            {skills.error || remote.error ? (
              <Failure message={skills.error || remote.error} />
            ) : pending ? (
              <Loading />
            ) : !list.length ? (
              <div className="paper center pad">
                {service ? (
                  <>
                    <h2>Bu hizmeti sunan kullanıcı henüz bulunmuyor.</h2>
                    <a className="btn" href="#/kesfet">
                      Başka hizmetleri keşfet
                    </a>
                  </>
                ) : (
                  <>
                    <h2>Sonuç bulunamadı</h2>
                    <p>
                      {apiBase
                        ? "Katalogdan bir beceri seçerek tekrar dene."
                        : "“Gitar” veya “Tasarım” aramayı dene."}
                    </p>
                    <button className="btn" onClick={() => clear()}>
                      Filtreleri temizle
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="grid">
                  {list.slice((page - 1) * 12, page * 12).map((p) => (
                    <PersonCard key={p.listingId ?? p.id} p={p} service />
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
                          aria-label={
                            !i ? "Önceki" : last ? "Sonraki" : String(i)
                          }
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
          </>
        )}
      </section>
      {draft && (
        <Modal side title="Filtreler" close={() => setDraft(null)}>
          {apiBase && (
            <small>
              Yalnızca seçtiğin bilgileri içeren ilanlar gösterilir.
            </small>
          )}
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
    </div>
  );
}
