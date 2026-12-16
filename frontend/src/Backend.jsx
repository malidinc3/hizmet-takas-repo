import React, { useState, useEffect } from "react";
import { Loading, Failure } from "./common";
const base = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
async function request(path, method = "GET", payload) {
  const res = await fetch(base + path, {
    method,
    headers: payload ? { "Content-Type": "application/json" } : {},
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok)
    throw Error(
      {
        401: "Yerel demo kimliği gerekli.",
        403: "Yetki yok.",
        404: "Kayıt bulunamadı.",
        422: "Alanları kontrol et.",
        503: "Geçici bağlantı hatası.",
      }[res.status] || "İstek başarısız.",
    );
  if (res.status !== 204) return res.json();
}
const blank = { type: "offered", skill_id: "", description: "" };
export default function Backend() {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [skills, setSkills] = useState([]),
    [me, setMe] = useState(null),
    [results, show] = useState([]),
    [draft, set] = useState(blank),
    [query, search] = useState(""),
    [type, filter] = useState(""),
    [notice, setNotice] = useState("");
  async function run(fn) {
    setBusy(true);
    fail("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      fail(
        e.name === "Error"
          ? e.message
          : "Sunucuya bağlanılamadı. API adresini ve CORS ayarını kontrol et.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function find() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (type) params.set("type", type);
    show(await request("/search?" + params));
  }
  async function init() {
    const { paths } = await request("/openapi.json");
    if (!paths["/skills"] || !paths["/search"])
      throw Error("Bu sunucuda katalog veya arama servisi yok.");
    setSkills(await request("/skills"));
    await find();
  }
  useEffect(() => {
    if (base) run(init);
  }, []);
  if (!base) return <Failure message="API bağlantısı ayarlanmadı" />;
  const mine = () => request("/users/" + me.id + "/services").then(show);
  return (
    <section className="paper pad stack">
      <h1>Yerel API denemesi</h1>
      <p>
        Değişiklikler bağlı sunucuya yazılır. Yalnızca yerel demo verisi kullan.
      </p>
      {error && <Failure message={error} retry={() => run(init)} />}
      {busy && <Loading />}
      {notice && <p role="status">{notice}</p>}
      <fieldset className="stack" disabled={busy}>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            run(find);
          }}
        >
          <input
            placeholder="Beceri ara"
            value={query}
            maxLength={100}
            onChange={(e) => search(e.target.value)}
          />
          <select aria-label="Tür" onChange={(e) => filter(e.target.value)}>
            <option value="">Tümü</option>
            <option value="offered">Sunulan</option>
            <option value="wanted">Aranan</option>
          </select>
          <button className="btn">Ara</button>
        </form>
        {!me ? (
          <button
            className="link"
            onClick={() => run(async () => setMe(await request("/users/me")))}
          >
            Yerel demo profilimi aç
          </button>
        ) : (
          <>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  setMe(
                    await request("/users/me", "PATCH", {
                      name: me.name,
                      bio: me.bio || null,
                    }),
                  );
                  setNotice("Profil güncellendi.");
                });
              }}
            >
              <label>
                Ad soyad
                <input
                  required
                  value={me.name}
                  onChange={(e) => setMe({ ...me, name: e.target.value })}
                />
              </label>
              <label>
                Hakkında
                <textarea
                  maxLength={300}
                  value={me.bio || ""}
                  onChange={(e) => setMe({ ...me, bio: e.target.value })}
                />
              </label>
              <button className="btn">Profili kaydet</button>
            </form>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await request(
                    draft.id ? "/services/" + draft.id : "/services",
                    draft.id ? "PATCH" : "POST",
                    {
                      skill_id: Number(draft.skill_id),
                      description: draft.description.trim(),
                      type: draft.type,
                    },
                  );
                  set(blank);
                  setNotice("İlan kaydedildi.");
                  await mine();
                });
              }}
            >
              <select
                aria-label="Beceri"
                required
                value={draft.skill_id}
                onChange={(e) => set({ ...draft, skill_id: e.target.value })}
              >
                <option value="">Beceri seç</option>
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="İlan türü"
                value={draft.type}
                onChange={(e) => set({ ...draft, type: e.target.value })}
              >
                <option value="offered">Sunulan</option>
                <option value="wanted">Aranan</option>
              </select>
              <textarea
                aria-label="Açıklama"
                required
                maxLength={500}
                value={draft.description}
                onChange={(e) => set({ ...draft, description: e.target.value })}
              />
              <button className="btn" disabled={!draft.description.trim()}>
                {draft.id ? "İlanı güncelle" : "İlan ekle"}
              </button>
            </form>
            <button onClick={() => run(mine)}>İlanlarım</button>
          </>
        )}
        {results.map((r) => (
          <div className="review stack" key={r.id}>
            <b>
              {skills.find((s) => s.id === r.skill_id)?.name} ·{" "}
              {r.type === "offered" ? "Sunulan" : "Aranan"}
            </b>
            {r.description}
            <button
              className="link"
              onClick={() =>
                run(async () => {
                  const user = await request("/users/" + r.user_id);
                  setNotice(user.name + " · " + (user.bio || ""));
                })
              }
            >
              Profil bilgisi
            </button>
            {me?.id === r.user_id && (
              <div className="row">
                <button onClick={() => set(r)}>Düzenle</button>
                <button
                  onClick={() => {
                    if (confirm("Bağlı sunucudaki bu ilan silinsin mi?"))
                      run(async () => {
                        await request("/services/" + r.id, "DELETE");
                        set(blank);
                        await mine();
                      });
                  }}
                >
                  Sil
                </button>
              </div>
            )}
          </div>
        ))}
        {!busy && !error && !results.length && <p>Sonuç bulunamadı.</p>}
      </fieldset>
    </section>
  );
}
