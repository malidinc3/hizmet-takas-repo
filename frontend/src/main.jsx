import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  MessageCircle,
  Bell,
  CircleUserRound,
  Menu,
  X,
  Mail,
} from "lucide-react";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./style.css";
import { AppContext, Brand, Modal, Failure, Loading } from "./common";
import { persistProfile } from "./services/listingService";
import { emptyProfile, go } from "./data";
import Matches from "./pages/Matches";
import Home from "./Home";
import { Auth, Onboarding } from "./Account";
import Discover from "./Discover";
import { Detail } from "./Detail";
import Profile from "./pages/Profile";
import {
  apiBase,
  apiRequest,
  emailCodeAuth,
  exampleMode,
  localActors,
  modeLink,
  sessionKey,
  readSession,
  clearSession,
} from "./services/api";
import { changeListing, fetchPerson, listingView, updateProfileLocation, uploadAvatar } from "./services/community";
import CategoryModeration from "./pages/CategoryModeration";
import MatchModeration from "./pages/MatchModeration";
import { BlockedUsers, CommunityAction, Messages, ModerationReports, Notifications } from "./pages/CommunityTools";
import Research from "./pages/Research";
import {
  restoreProfileDetails,
  saveProfileDetails,
} from "./services/localProfileDetails";
import { SwapForm, Exchanges } from "./pages/Exchanges";
const blockedStorageKey = apiBase ? "apiBlocked" : "demoBlocked";
function currentRoute() {
  if (location.hash.split("?")[0] === "#/yonetim") {
    const tab = new URLSearchParams(location.hash.split("?")[1]).get("tab");
    history.replaceState(
      null,
      "",
      "#/profil/ben" + (tab === "1" ? "?tab=1" : ""),
    );
  }
  return location.hash;
}
function Header({ member, logout, path, notify, capabilities, actor }) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!member || !actor || !apiBase) return;
    let active = true;
    let sequence = 0;
    async function update() {
      if (document.hidden) return;
      const current = ++sequence;
      try {
        const result = await apiRequest("/notifications/counts", "GET", undefined, actor);
        if (active && current === sequence) setCounts(result);
      } catch {
        // Keep the last counts until the next refresh.
      }
    }
    update();
    const timer = setInterval(update, 5000);
    window.addEventListener("inbox-read", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("inbox-read", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [member, actor]);
  const [open, set] = useState("");
  useEffect(() => {
    function dismiss(e) {
      if (
        e.key === "Escape" ||
        (e.type === "click" && !e.target.closest("header"))
      )
        set("");
    }
    document.addEventListener("click", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("click", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, []);
  const link = (to, text) => (
    <a
      href={"#/" + to}
      onClick={() => set("")}
      className={to === path ? "current" : to === "uye" ? "btn" : ""}
    >
      {text}
    </a>
  );
  const toggle = (v) => set(open === v ? "" : v);
  return (
    <header>
      <Brand />
      <button
        className="icon hamburger"
        aria-label="Menü"
        aria-expanded={Boolean(open)}
        aria-controls="main-nav"
        onClick={() => toggle("nav")}
      >
        {open ? <X /> : <Menu />}
      </button>
      <nav id="main-nav" aria-label="Ana menü" className={open ? "show" : ""}>
        {link("", "Ana sayfa")}
        {link("kesfet", "Keşfet")}
        {exampleMode && (
          <a
            className="link"
            href={modeLink(path === "uye" ? "/uye" : "/giris", false)}
          >
            Gerçek hesaba dön
          </a>
        )}
        {member ? (
          <>
            {link("eslesmeler", "Eşleşmeler")}
            {link("takaslar", "Takaslarım")}
            <button
              className="icon"
              aria-label={counts.messages ? `Mesajlar, ${counts.messages} okunmam??` : "Mesajlar"}
              onClick={() => apiBase ? go("/mesajlar") : notify("Demo hesabında henüz mesaj yok.")}
            >
              <MessageCircle />
              {counts.messages > 0 && <span className="inbox-count">{counts.messages}</span>}
            </button>
            <button
              className="icon"
              aria-label={counts.notifications ? `Bildirimler, ${counts.notifications} okunmam??` : "Bildirimler"}
              onClick={() => apiBase ? go("/bildirimler") : notify("Yeni bildirim yok.")}
            >
              <Bell />
              {counts.notifications > 0 && <span className="inbox-count">{counts.notifications}</span>}
            </button>
            <button
              className="icon"
              aria-label="Profil menüsü"
              aria-expanded={open === "user"}
              onClick={() => toggle("user")}
            >
              <CircleUserRound />
            </button>
          </>
        ) : (
          <>
            {link("giris", "Giriş yap")}
            {link("uye", "Üye ol")}
          </>
        )}
        {open === "user" && (
          <aside className="paper stack">
            {link("profil/ben", "Profilim")}
            {capabilities.categories && link("kategori-onaylari", "Kategori onayları")}
            {capabilities.categories && link("eslesme-onaylari", "Eşleşme onayları")}
            {capabilities.moderation && link("sikayetler", "Şikâyet yönetimi")}
            {capabilities.research && link("arastirma", "Araştırma kayıtları")}
            {apiBase && link("engellenenler", "Engellenen kullanıcılar")}
            <button
              onClick={() => notify("Hesap ayarları henüz tasarım aşamasında.")}
            >
              Hesap ayarları
            </button>
            <button onClick={logout}>Çıkış yap</button>
          </aside>
        )}
      </nav>
    </header>
  );
}
function App() {
  const [hash, setHash] = useState(currentRoute),
    [profile, setProfile] = useState(() => {
      const saved = !apiBase && JSON.parse(sessionStorage.getItem("demoProfile") || "null");
      if (!saved) return emptyProfile;
      // Earlier onboarding sessions saved listings without identifiers.
      return {
        ...saved,
        offered: saved.offered.map(item => ({ ...item, id: item.id ?? crypto.randomUUID() })),
      };
    }),
    [member, setMember] = useState(
      !apiBase && !!(sessionStorage.demo || localStorage.demo),
    ),
    [restoring, setRestoring] = useState(() => emailCodeAuth && Boolean(readSession())),
    [restoreError, setRestoreError] = useState(false),
    [hidden, hide] = useState(false),
    [dialog, setDialog] = useState(null),
    [offers, setOffers] = useState([]),
    [blocked, setBlocked] = useState(() =>
      JSON.parse(sessionStorage.getItem(blockedStorageKey) || "[]"),
    );
  useEffect(() => {
    if (apiBase) {
      if (emailCodeAuth) {
        if (readSession()) {
          login()
            .catch((error) => {
              if (error.status === 401) clearSession();
              else setRestoreError(true);
            })
            .finally(() => setRestoring(false));
        } else setRestoring(false);
        return;
      }
      const actor = localActors && sessionStorage.getItem("localDemoActor");
      if (actor)
        login(false, actor).catch(() =>
          sessionStorage.removeItem("localDemoActor"),
        );
      return;
    }
  }, []);
  useEffect(() => {
    if (apiBase) return;
    if (member) {
      try {
        persistProfile(profile);
      } catch {
        setDialog({
          title: "Depolama alanı dolu",
          body: (
            <p>
              Son değişiklikler yalnızca bellekte. Daha küçük bir profil görseli
              seç.
            </p>
          ),
        });
      }
    } else sessionStorage.removeItem("demoProfile");
  }, [profile, member]);
  const [route, params] = hash.slice(2).split("?"),
    [path, id] = route.split("/"),
    query = new URLSearchParams(params);
  const [capabilities, setCapabilities] = useState({});
  useEffect(() => {
    setCapabilities({});
    if (!apiBase || !member || !profile.id) return;
    let current = true;
    apiRequest("/users/me/capabilities", "GET", undefined, profile.id).then(
      (data) => { if (current && data) setCapabilities(data); },
      () => {},
    );
    apiRequest("/blocks", "GET", undefined, profile.id).then((rows) => {
      if (current && Array.isArray(rows)) setBlocked(rows.map((row) => row.blocked_id));
    }, () => {});
    return () => { current = false; };
  }, [member, profile.id]);
  useEffect(() => {
    function change(event) {
      const next = currentRoute();
      setHash(next);
      setDialog(null);
      if (
        !next.startsWith("#/profil/") ||
        new URL(event.oldURL).hash.split("?")[0] !== next.split("?")[0]
      )
        window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const close = () => setDialog(null);
  const notify = (text, title = "Hizmet Takası") =>
    setDialog({ title, body: <p>{text}</p> });
  async function login(remember = false, actor, token) {
    if (apiBase) {
      if (emailCodeAuth) {
        if (token) {
          clearSession();
          (remember ? localStorage : sessionStorage).setItem(sessionKey, token);
        }
        const current = await fetchPerson("me");
        setProfile(await restoreProfileDetails(current));
        setMember(true);
        return;
      }
      if (!localActors) throw new Error("Oturum servisi henüz bağlı değil.");
      const current = await fetchPerson("me", actor);
      sessionStorage.setItem("localDemoActor", current.id);
      setProfile(await restoreProfileDetails(current));
      setMember(true);
      return;
    }
    (remember ? localStorage : sessionStorage).demo = "1";
    setMember(true);
  }
  async function logout() {
    if (emailCodeAuth) {
      try {
        await apiRequest("/auth/email-code/logout", "POST");
      } catch (error) {
        if (error.status !== 401) return notify(error.message);
      }
      clearSession();
    }
    if (apiBase) sessionStorage.removeItem("localDemoActor");
    else {
      delete localStorage.demo;
      delete sessionStorage.demo;
    }
    setMember(false);
    setProfile(emptyProfile);
    setOffers([]);
    setBlocked([]);
    sessionStorage.removeItem(blockedStorageKey);
    hide(false);
    go("/");
  }
  async function saveProfile() {
    const updated = await apiRequest(
      "/users/me",
      "PATCH",
      { name: profile.name.trim(), bio: profile.bio },
      profile.id,
    );
    setProfile((old) => ({ ...old, ...updated, bio: updated.bio ?? "" }));
    await updateProfileLocation(profile);
    const { city, district, serverAvatar } = profile;
    await saveProfileDetails(profile, { image: serverAvatar || "", city, district }).catch(() => {});
  }
  async function saveProfilePhoto() {
    const image = await uploadAvatar(profile);
    setProfile((old) => ({ ...old, image, serverAvatar: image }));
    await saveProfileDetails(profile, { image }).catch(() => {});
  }
  async function setListingAvailability(kind, item) {
    const row = await apiRequest(`/services/${item.id}/availability`, "PATCH", { active: item.active === false }, profile.id);
    const { active, paused } = listingView(row, profile.skills);
    setProfile((old) => ({ ...old, [kind]: old[kind].map((listing) => listing.id === item.id ? { ...listing, active, paused } : listing) }));
  }
  async function saveListing(kind, index, draft) {
    const saved = await changeListing(profile, kind, index, draft);
    const previousId = profile[kind][index]?.id;
    const listingDetails = { ...profile.listingDetails };
    let entry = saved;
    if (draft) {
      const { category, mode, level, priority } = draft;
      const details = { category: saved.category_name || category, mode, level, priority };
      listingDetails[saved.id] = details;
      entry = { ...saved, ...details };
    } else delete listingDetails[previousId];
    setProfile((old) => ({
      ...old,
      listingDetails,
      [kind]: !draft
        ? old[kind].filter((row) => row.id !== previousId)
        : previousId
          ? old[kind].map((row) => (row.id === previousId ? entry : row))
          : [...old[kind], entry],
    }));
    try {
      await saveProfileDetails(profile, { listingDetails });
    } catch {
      notify("İlan işlemi tamamlandı. Ek alanlar tarayıcıya kaydedilemedi.");
    }
  }
  function action(title, p, want) {
    if (!member)
      return setDialog({
        title: "Önce giriş yap",
        body: (
          <>
            <p>Bu işleme devam etmek için topluluğa katıl.</p>
            <a className="btn" href="#/giris">
              Giriş yap
            </a>
            <a href="#/uye">Üye ol</a>
          </>
        ),
      });
    if (
      p === profile ||
      (apiBase && p.id === profile.id) ||
      !Number.isInteger(p.id) ||
      blocked.includes(p.id)
    )
      return notify("Bu kullanıcıyla yeni bir işlem başlatamazsın.");
    const swap = title === "Takas teklif et",
      report = title.includes("şikâyet"),
      block = title === "Kullanıcıyı engelle";
    if (apiBase && swap)
      return setDialog({
        title,
        body: (
          <SwapForm
            profile={profile}
            person={p}
            want={want}
            close={close}
            done={() => {
              close();
              go("/takaslar");
            }}
          />
        ),
      });
    if (apiBase && p.remote) return setDialog({ title, body: <CommunityAction person={p} title={title} /> });
    setDialog({
      title,
      body: (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (swap) {
              const data = new FormData(e.currentTarget);
              const title = data.get("requested") || p.title;
              const serviceIndex = p.offers.indexOf(title);
              const offer = {
                p: { ...p, title },
                want: data.get("offered") || want,
                serviceIndex,
              };
              setOffers((old) => [...old, offer]);
            }
            if (block) {
              const next = [...blocked, p.id];
              setBlocked(next);
              try {
                sessionStorage.setItem(blockedStorageKey, JSON.stringify(next));
              } catch {
                return notify(
                  "Engelleme yalnızca sayfa yenilenene kadar geçerli.",
                );
              }
            }
            notify(
              block
                ? "Kullanıcı engellendi. Yeni mesaj ve teklif gönderilemez."
                : report
                  ? "Demo şikâyet formu tamamlandı. Sunucuya veri gönderilmedi."
                  : swap
                    ? "Örnek teklif Takaslarım listesine eklendi."
                    : "Demo tamamlandı. Sunucuya veri gönderilmedi.",
            );
          }}
        >
          {apiBase && !block && (
            <small>Örnek form. Girdiklerin gönderilmez.</small>
          )}
          <p>
            {p.name} ·{" "}
            {swap
              ? want
                ? p.title + " karşılığında " + want
                : "Örnek teklif"
              : block
                ? "Bu kullanıcıyı engellemek istiyor musun? Bu oturumda yeni mesaj ve teklif gönderemeyeceksin."
                : "Örnek işlem"}
          </p>
          {swap && !want && (
            <>
              <label>
                Sunacağın hizmet
                <select required name="offered" defaultValue="">
                  <option value="">Hizmet seç</option>
                  {profile.offered
                    .filter((item) => item.active !== false)
                    .map((item, i) => (
                      <option key={i}>{item.title}</option>
                    ))}
                </select>
              </label>
              {!profile.offered.some((item) => item.active !== false) && (
                <a className="link" href="#/profil/ben">
                  Önce bir hizmet ekle
                </a>
              )}
              <label>
                İstediğin hizmet
                <select required name="requested">
                  {p.offers.map((title) => (
                    <option key={title}>{title}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {report && (
            <label>
              Şikâyet nedeni
              <select required defaultValue="">
                <option value="">Seçiniz</option>
                {[
                  "Uygunsuz davranış",
                  "Spam",
                  "Dolandırıcılık şüphesi",
                  "Diğer",
                ].map((reason) => (
                  <option key={reason}>{reason}</option>
                ))}
              </select>
            </label>
          )}
          {!block && (
            <textarea
              aria-label="Açıklama"
              placeholder={
                swap
                  ? "Teklifine not ekle"
                  : report
                    ? "Ek açıklama (isteğe bağlı)"
                    : "Açıklama yaz"
              }
              required={!swap && !report}
            />
          )}
          <button className="btn">
            {block ? "Engelle" : swap ? "Teklifi onayla" : "Gönder"}
          </button>
          <button type="button" onClick={close}>
            Vazgeç
          </button>
        </form>
      ),
    });
  }
  const ctx = {
    profile,
    setProfile,
    member,
    login,
    hidden,
    hide: () => hide(true),
    action,
    notify,
    blocked,
    setBlocked,
    close,
    setDialog,
    saveProfile,
    saveProfilePhoto,
    saveListing,
    setListingAvailability,
  };
  const auth = ["giris", "uye", "dogrula", "unuttum", "yenile"];
  const own = member && (!id || id === "ben");
  let page;
  if (restoring) page = <Loading />;
  else if (restoreError)
    page = <Failure message="Oturum bilgileri yüklenemedi." retry={() => location.reload()} />;
  else if (location.pathname === "/verify-email") page = <Auth path="dogrula" />;
  else if (!path) page = <Home />;
  else if (auth.includes(path)) page = <Auth path={path} />;
  else if (path === "eslesme-onaylari" && apiBase)
    page = member ? <MatchModeration /> : <Auth path="giris" afterLogin="/eslesme-onaylari" />;
  else if (path === "kategori-onaylari" && apiBase)
    page = member ? <CategoryModeration /> : <Auth path="giris" afterLogin="/kategori-onaylari" />;
  else if (apiBase && ["mesajlar", "bildirimler", "engellenenler", "sikayetler", "arastirma"].includes(path))
    page = !member ? <Auth path="giris" afterLogin={hash.slice(1)} />
      : path === "mesajlar" ? <Messages key={id} id={id} />
      : path === "bildirimler" ? <Notifications />
      : path === "engellenenler" ? <BlockedUsers /> : path === "arastirma" ? <Research /> : <ModerationReports />;
  else if (path === "kesfet") page = <Discover query={query} />;
  else if (path === "hizmet")
    page = <Detail id={id} service={query.get("service")} />;
  else if (path === "profil" && apiBase && member && Number(id) === profile.id)
    page = <Profile id="ben" tab={query.get("tab")} />;
  else if (path === "profil" && id !== "ben")
    page = <Profile id={id} tab={query.get("tab")} />;
  else if (
    !member &&
    ["basla", "profil", "eslesmeler", "takaslar"].includes(path)
  )
    page = <Auth path="giris" afterLogin={hash.slice(1)} />;
  else if (path === "basla") page = <Onboarding step={Number(id) || 1} />;
  else if (path === "profil" && own)
    page = <Profile id="ben" tab={query.get("tab")} />;
  else if (path === "eslesmeler") page = <Matches />;
  else if (path === "takaslar" && apiBase) page = <Exchanges id={id} />;
  else if (path === "takaslar") {
    page = (
      <section className="paper pad stack">
        <h1>Takaslarım</h1>
        <p>Bu oturumdaki örnek teklifler</p>
        {offers.length ? (
          offers.map((m, i) => (
            <a
              className="mint pad round"
              key={i}
              href={
                "#/hizmet/" +
                m.p.id +
                (m.serviceIndex > 0 ? "?service=" + m.serviceIndex : "")
              }
            >
              {m.p.name + " · " + m.want + " ⇄ " + m.p.title + " · Bekliyor"}
            </a>
          ))
        ) : (
          <p>Henüz sonuç yok.</p>
        )}
        <a className="btn" href="#/profil/ben">
          Hizmetlerimi düzenle
        </a>
        <a href="#/kesfet">Keşfet</a>
      </section>
    );
  } else page = <Failure message="Sayfa bulunamadı" />;
  return (
    <AppContext.Provider value={ctx}>
      <a className="skip-nav" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main-content").focus();
      }}>İçeriğe geç</a>
      {!restoring && !restoreError && <Header
        actor={profile.id}
        key={"nav" + hash + member + profile.id}
        {...{ member, logout, path, notify, capabilities }}
      />}
      <main
        id="main-content"
        tabIndex={-1}
        className={path ? "shell" : "home"}
        key={path === "profil" ? route : hash}
      >
        {page}
      </main>
      <footer>
        <div className="shell">
          <div>
            <Brand />
            <h3>Yetenekler buluşur, hayat kolaylaşır.</h3>
            <div className="row">
              {["Instagram", "LinkedIn", "E-posta"].map((n, i) => (
                <button
                  aria-label={n}
                  key={n}
                  onClick={() =>
                    notify("İletişim adresi henüz belirlenmedi.", n)
                  }
                >
                  {i === 2 ? (
                    <Mail />
                  ) : i === 1 ? (
                    <b>in</b>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17" cy="7" r="1" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="footlinks">
            {[
              "Hakkımızda",
              "Nasıl çalışır?",
              "İletişim",
              "Sıkça sorulan sorular",
              "Gizlilik politikası",
              "Kullanım koşulları",
              "KVKK",
            ].map((n, i) => (
              <button
                key={n}
                onClick={() =>
                  notify(
                    [
                      "Hizmet Takası, becerilerini parasız paylaşmak isteyenleri buluşturur.",
                      "Profilini oluştur, hizmetleri keşfet ve karşılıklı teklif gönder.",
                      "İletişim adresi henüz belirlenmedi.",
                      "Takas ücretli mi? Hayır, yalnızca karşılıklı hizmet paylaşılır.",
                    ][i] || "Bu metin henüz hazırlanmadı.",
                    n,
                  )
                }
              >
                {n}
              </button>
            ))}
          </div>
          <small>
            © 2026 Hizmet Takası{!apiBase && " · Örnek verilerle çalışan demo"}
          </small>
          {apiBase && (
            <a className="link" href={modeLink("/")}>
              Örnek uygulamayı aç
            </a>
          )}
        </div>
      </footer>
      {dialog && (
        <Modal title={dialog.title} close={close}>
          {dialog.body}
        </Modal>
      )}
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
