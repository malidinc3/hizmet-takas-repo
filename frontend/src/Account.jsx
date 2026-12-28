import React, { useState } from "react";
import {
  Eye,
  EyeOff,
  Check,
  Mail,
  PartyPopper,
  Trash2,
  Pencil,
  Plus,
} from "lucide-react";
import { go, locationText } from "./data";
import ListingFields from "./components/ListingFields";
import { emptyListing } from "./services/listingService";
import { useApp, Place, Avatar, Modal } from "./common";
import { fetchDistricts, useApiData } from "./services/community";
import { avatarPreview } from "./services/imagePreview";
export function passwordChecks(pw) {
  return [
    ["8 karakter", [...pw].length >= 8 && [...pw].length <= 128],
    ["Bir büyük harf", /\p{Lu}/u.test(pw)],
    ["Bir rakam", /\d/.test(pw)],
  ];
}
export function Password({ label, value, set, current = false, confirmation = false }) {
  const [visible, toggle] = useState(false);
  return (
    <label>
      {label}
      <div className="password">
        <input
          name={confirmation ? "password-confirmation" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          spellCheck={false}
          type={visible ? "text" : "password"}
          maxLength={128}
          value={value}
          onChange={(e) => set(e.target.value)}
          required
        />
        <button
          className="icon"
          type="button"
          aria-label={label + (visible ? " gizle" : " göster")}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </label>
  );
}
import {
  apiBase,
  apiRequest,
  emailCodeAuth,
  localActors,
} from "./services/api";

export function Auth({ path, afterLogin = "/" }) {
  const { profile, setProfile, notify, login, member } = useApp();
  const [email, setEmail] = useState(
      (apiBase && sessionStorage.getItem("verificationEmail")) ||
        profile.email ||
        "",
    ),
    [name, setName] = useState(profile.name || ""),
    [pw, setPw] = useState(""),
    [again, setAgain] = useState(""),
    [state, setState] = useState(() =>
      emailCodeAuth && path === "dogrula" && member && !sessionStorage.getItem("registrationChallenge")
        ? "done"
        : "",
    ),
    [remember, setRemember] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [code, setCode] = useState("");
  const token =
    location.pathname === "/verify-email" &&
    new URLSearchParams(location.hash.slice(1)).get("token");
  const signup = path === "uye",
    signin = path === "giris",
    verify = path === "dogrula",
    reset = path === "yenile",
    forgot = path === "unuttum";
  const checks = passwordChecks(pw),
    strength = checks.filter((r) => r[1]).length;
  const titles = {
    uye: "Topluluğumuza katıl!",
    giris: "Tekrar hoş geldin!",
    dogrula: "E-postanı doğrula",
    unuttum: "Şifreni mi unuttun?",
    yenile: "Şifreni yenile",
  };
  const actions = {
    uye: "Ücretsiz üye ol",
    giris: "Giriş yap",
    unuttum: emailCodeAuth ? "Yenileme kodu gönder" : "Yenileme bağlantısı gönder",
    yenile: "Şifremi yenile",
  };
  async function run(operation) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (emailCodeAuth) return run(async () => {
      if (signup) {
        const result = await apiRequest("/auth/password/register", "POST", { name: name.trim(), email, password: pw });
        sessionStorage.setItem("verificationEmail", email);
        sessionStorage.setItem("registrationChallenge", result.challenge_id);
        go("/dogrula");
      } else if (signin) {
        const result = await apiRequest("/auth/password/login", "POST", { email, password: pw });
        await login(remember, undefined, result.access_token);
        go(afterLogin);
      } else if (forgot) {
        await requestReset();
      } else if (reset) {
        await apiRequest("/auth/password/reset/confirm", "POST", {
          challenge_id: sessionStorage.getItem("resetChallenge"), code, password: pw,
        });
        sessionStorage.removeItem("resetChallenge");
        setState("done");
      }
    });
    if (apiBase && signup)
      return run(async () => {
        const pendingEmail = sessionStorage.getItem("verificationEmail");
        if (pendingEmail !== email.trim().toLowerCase()) {
          const created = await apiRequest("/users", "POST", {
            name: name.trim(),
            email,
          });
          sessionStorage.setItem("verificationEmail", created.email);
          sessionStorage.setItem("verificationActor", created.id);
        }
        await apiRequest("/auth/email-verification/request", "POST", { email });
        go("/dogrula");
      });
    if (signup) {
      setProfile({ ...profile, name: name.trim(), email });
      go("/dogrula");
    }
    if (signin) {
      login(remember);
      setProfile({ ...profile, name: profile.name || "Demo Üye", email });
      go(afterLogin);
    }
    if (forgot) setState("sent");
    if (reset) setState("done");
  }
  async function requestReset() {
    const result = await apiRequest("/auth/password/reset/request", "POST", { email });
    sessionStorage.setItem("resetChallenge", result.challenge_id);
    setState("sent");
  }
  function resend() {
    if (emailCodeAuth) return run(requestReset);
    if (apiBase)
      return run(async () => {
        await apiRequest("/auth/email-verification/request", "POST", { email });
        setState("sent");
      });
    setState(forgot ? "sent" : "");
    notify("Demo bağlantısı yenilendi. Gerçek e-posta gönderilmedi.");
  }
  let form = (
    <form className="stack" onSubmit={submit}>
      {signup && (
        <label>
          Ad soyad
          <input
            value={name}
            name="name"
            autoComplete="name"
            pattern=".*\S.*"
            maxLength={80}
            required
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}
      {!reset && (
        <label>
          E-posta
          <input
            type="email"
            name="email"
            autoComplete={signin ? "username" : "email"}
            spellCheck={false}
            maxLength={254}
            required
            value={email}
            placeholder="ornek@example.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {!forgot && (!apiBase || emailCodeAuth) && (
        <Password
          label={reset ? "Yeni şifre" : "Şifre"}
          current={signin}
          value={pw}
          set={setPw}
        />
      )}
      {(!apiBase || emailCodeAuth) && (signup || reset) && (
        <>
          <small>
            {checks.map(([n, ok]) => (
              <span key={n} className={ok ? "ok" : ""}>
                {ok ? "✓ " : "○ "}
                {n}{" "}
              </span>
            ))}
          </small>
          {reset && (
            <label>
              Şifre gücü <progress max="3" value={strength} />
            </label>
          )}
          <Password label="Şifre tekrarı" value={again} set={setAgain} confirmation />
          {again && (
            <small role="status">
              {pw === again ? "Şifreler eşleşiyor" : "Şifreler eşleşmiyor"}
            </small>
          )}
        </>
      )}
      {signup && (
        <>
          <label className="row">
            <input type="checkbox" required />
            Kullanım koşullarını kabul ediyorum.
          </label>
        </>
      )}
      {emailCodeAuth && reset && <CodeField code={code} setCode={setCode} />}
      {signin && (
        <div className="row between">
          <label className="row">
            <input
              type="checkbox"
              checked={remember}
              onChange={() => setRemember(!remember)}
            />
            Beni hatırla
          </label>
          <a className="link" href="#/unuttum">
            Şifremi unuttum
          </a>
        </div>
      )}
      <button
        className="btn"
        disabled={
          busy ||
          (signup || reset) && (strength < 3 || pw !== again)
        }
      >
        {busy ? "İşleniyor…" : actions[path]}
      </button>
      {reset && !emailCodeAuth && (
        <button type="button" onClick={() => setState("expired")}>
          Süresi dolmuş bağlantıyı dene
        </button>
      )}
      {signin ? (
        <a href="#/uye">
          Hesabın yok mu? <b>Üye ol</b>
        </a>
      ) : (
        <a href="#/giris">Giriş ekranına dön</a>
      )}
    </form>
  );
  if (verify || state === "sent")
    form = (
      <>
        <Mail className="large" />
        {verify ? (
          <>
            <small>1 Kayıt → 2 Doğrulama → 3 Profil</small>
            <b>{email || "ornek@example.com"}</b>
            <p>Doğrulama bağlantısını açmanı bekliyoruz.</p>
          </>
        ) : (
          <p>
            {emailCodeAuth
              ? "Bu adresle kayıtlı bir hesap varsa yenileme kodu gönderilir."
              : "Bu adresle kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderilir."}
          </p>
        )}
        <p>Spam klasörünü de kontrol et.</p>
        <button className="link" onClick={resend}>
          Tekrar gönder
        </button>
        {verify ? (
          <>
            <a href="#/uye">E-posta adresini değiştir</a>
            <button className="btn" onClick={() => setState("done")}>
              Demo bağlantısını aç
            </button>
            <button onClick={() => setState("expired")}>
              Süresi dolmuş bağlantıyı dene
            </button>
          </>
        ) : (
          <>
            <a className="btn" href="#/yenile">
              {emailCodeAuth ? "Yenileme kodunu gir" : "Demo bağlantısını aç"}
            </a>
            <a href="#/giris">Giriş ekranına dön</a>
          </>
        )}
      </>
    );
  if (state === "expired")
    form = (
      <>
        <p className="error">Bağlantı geçersiz veya süresi dolmuş.</p>
        {verify ? (
          <button className="btn" onClick={resend}>
            Tekrar gönder
          </button>
        ) : (
          <a href="#/unuttum">Yeni bağlantı iste</a>
        )}
      </>
    );
  if (state === "done")
    form = (
      <>
        <Check className="large" />
        <h3>{verify ? "E-posta doğrulandı" : "Şifren yenilendi"}</h3>
        {verify ? (
          <button
            className="btn"
            onClick={() => {
              if (!emailCodeAuth) login();
              go("/basla");
            }}
          >
            Profilini oluştur
          </button>
        ) : (
          <a className="btn" href="#/giris">
            Giriş yap
          </a>
        )}
      </>
    );
  if (apiBase && !emailCodeAuth && signin)
    form = (
      <div className="stack">
        {localActors ? (
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await login(false, sessionStorage.getItem("verifiedDemoActor"));
                go(afterLogin);
              })
            }
          >
            Yerel demo ile giriş yap
          </button>
        ) : (
          <p>Hesap oturumu henüz kullanıma açık değil.</p>
        )}
        {localActors && <a href="#/uye">Üye ol</a>}
      </div>
    );
  if (apiBase && !emailCodeAuth && signup && !localActors)
    form = <p>Üyelik henüz kullanıma açık değil.</p>;
  if (apiBase && !emailCodeAuth && (forgot || reset))
    form = <p>Şifre yenileme henüz kullanıma açık değil.</p>;
  if (apiBase && !emailCodeAuth && verify)
    form = (
      <div className="stack">
        <Mail className="large" />
        {state === "done" ? (
          <>
            <h3>E-posta doğrulandı</h3>
            <a className="btn" href="/#/giris">
              Giriş ekranına dön
            </a>
          </>
        ) : token ? (
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await apiRequest("/auth/email-verification/confirm", "POST", {
                  token,
                });
                const actor = sessionStorage.getItem("verificationActor");
                if (actor && localActors)
                  sessionStorage.setItem("verifiedDemoActor", actor);
                sessionStorage.removeItem("verificationActor");
                sessionStorage.removeItem("verificationEmail");
                history.replaceState(null, "", "/verify-email");
                setState("done");
              })
            }
          >
            E-postamı doğrula
          </button>
        ) : (
          <>
            <label>
              E-posta{" "}
              <input
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button
              className="btn"
              disabled={busy || !email.trim()}
              onClick={resend}
            >
              {state === "sent"
                ? "Tekrar gönder"
                : "Doğrulama bağlantısı gönder"}
            </button>
            {state === "sent" && (
              <p>
                Adres uygunsa doğrulama bağlantısı gönderilir. Spam klasörünü de
                kontrol et.
              </p>
            )}
          </>
        )}
      </div>
    );
  if (emailCodeAuth && verify && state === "alreadyRegistered") {
    form = (
      <>
        <p className="error" role="alert">Bu e-posta adresi zaten kayıtlı.</p>
        <a className="btn" href="#/giris">Giriş yap</a>
        <a href="#/unuttum">Şifremi unuttum</a>
      </>
    );
  } else if (emailCodeAuth && verify && state !== "done") {
    const challenge = sessionStorage.getItem("registrationChallenge");
    form = challenge ? <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      run(async () => {
        const result = await apiRequest("/auth/email-code/confirm", "POST", { challenge_id: challenge, code }).catch((failure) => {
          if (failure.code !== "email_already_registered") throw failure;
          sessionStorage.removeItem("registrationChallenge");
          setState("alreadyRegistered");
          return null;
        });
        if (!result) return;
        sessionStorage.removeItem("registrationChallenge");
        sessionStorage.removeItem("verificationEmail");
        await login(false, undefined, result.access_token);
        setState("done");
      });
    }}>
      <Mail className="large" />
      <small>1 Kayıt → 2 Doğrulama → 3 Profil</small>
      <b>{email}</b>
      <p>E-postana gönderilen 6 haneli doğrulama kodunu gir.</p>
      <CodeField code={code} setCode={setCode} />
      <button className="btn" disabled={busy}>{busy ? "Doğrulanıyor…" : "Kodu doğrula"}</button>
      <a href="#/uye">Tekrar gönder veya e-posta adresini değiştir</a>
    </form> : (
      <>
        <a className="btn" href="#/giris">Giriş yap</a>
        <a href="#/uye">Kayıt ekranına dön</a>
      </>
    );
  }
  if (emailCodeAuth && reset && state !== "done" && !sessionStorage.getItem("resetChallenge")) {
    form = <a href="#/unuttum">Yeni kod iste</a>;
  }
  return (
    <section className={signin || signup ? "two account" : "narrow"}>
      {(signin || signup) && (
        <div className={`account-visual stack${signin ? " signin-visual" : ""}`}>
          {signup ? (
            <div className="signup-intro">
              <h2>Hizmatch nedir?</h2>
              <p>
                Sen ihtiyaçlarını ve paylaşabileceğin yeteneklerini yaz.
                Biz de seni para ödemeden hizmet alışverişi yapabileceğin
                takas arkadaşlarıyla buluşturalım.
              </p>
            </div>
          ) : (
            <h2>Yetenekler buluşur, hayat kolaylaşır.</h2>
          )}
          <img
            className="fill"
            width={signin ? 1671 : 900}
            height={signin ? 941 : 600}
            src={signin ? "/photos/skill-network.png" : "/photos/pexels-pnw-prod-7625042.jpg"}
            alt={signin ? "Bir masa etrafında farklı becerilerini paylaşan beş kişi" : "Göl manzarasına karşı omuz omuza duran arkadaşlar"}
          />
        </div>
      )}
      <div className="paper pad stack">
        <h1>{titles[path]}</h1>
        {(!apiBase || localActors) && (
          <small>
            {apiBase
              ? "Yerel demo"
              : "Demo · Gerçek şifre kullanma. E-posta gönderilmez."}
          </small>
        )}
        {!apiBase && (signup || signin || reset) && (
          <small>
            Örnek şifre: <code>Demo1234</code>
          </small>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {form}
        {(signup || signin) && <div className="row auth-info">
          {signup && <>
            <a className="link" href="/#/kullanim-kosullari" target="_blank" rel="noopener noreferrer">Kullanım koşulları</a>
            <a className="link" href="/#/gizlilik-politikasi" target="_blank" rel="noopener noreferrer">Gizlilik</a>
          </>}
          <a className="link" href="/#/kvkk" target="_blank" rel="noopener noreferrer">KVKK Aydınlatma Metni</a>
          <small>Metinler yeni sekmede açılır.</small>
        </div>}
      </div>
    </section>
  );
}
export function CodeField({ code, setCode, label = "Doğrulama kodu", name = "code" }) {
  return <label>{label}
    <input name={name} spellCheck={false} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required
      onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ""))} />
  </label>;
}
const steps = [
  "Seni tanıyalım!",
  "Hizmet ekle",
  "İhtiyaçlarını belirle",
  "Hazırsın!",
];
function Listings({ kind, next }) {
  const { profile, setProfile, saveListing, notify } = useApp(),
    wanted = kind === "wanted",
    list = profile[kind];
  const initial = emptyListing();
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [draft, set] = useState(() => {
      const title = new URLSearchParams(location.hash.split("?")[1] || "")
        .get("title")
        ?.trim()
        .slice(0, 100);
      return wanted &&
        title &&
        !list.some(
          (item) =>
            item.title.toLocaleLowerCase("tr") ===
            title.toLocaleLowerCase("tr"),
        )
        ? { ...initial, title }
        : initial;
    }),
    [index, edit] = useState(-1);
  const untouched =
    index === -1 &&
    Object.keys(initial).every((key) => draft[key] === initial[key]);

  function save(next) {
    setProfile({ ...profile, [kind]: next });
    resetEditor();
  }
  function resetEditor() {
    edit(-1);
    set(initial);
  }
  async function saveRemote(position, entry) {
    if (busy) return false;
    setBusy(true);
    try {
      await saveListing(kind, position, entry);
      return true;
    } catch (error) {
      notify(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {deleting !== null && (
        <Modal
          title={wanted ? "İhtiyacı sil" : "Hizmeti sil"}
          close={() => setDeleting(null)}
        >
          <p>“{list[deleting].title}” kaydı silinsin mi?</p>
          <div className="row">
            <button
              className="btn danger-btn"
              disabled={busy}
              onClick={async () => {
                if (apiBase) {
                  if (!(await saveRemote(deleting, null))) return;
                } else
                  setProfile({
                    ...profile,
                    [kind]: list.filter((_, i) => i !== deleting),
                  });
                if (index === deleting) {
                  edit(-1);
                  set(initial);
                } else if (index > deleting) edit(index - 1);
                setDeleting(null);
              }}
            >
              Evet, sil
            </button>
            <button className="btn white" onClick={() => setDeleting(null)}>Vazgeç</button>
          </div>
        </Modal>
      )}
      {list.map((item, i) => (
        <div
          className={"service-item round pad row between " + (wanted ? "pale-blue" : "soft-blue")}
          key={i}
        >
          <div>
            {!wanted && <small className="service-number">{i + 1}. Hizmet</small>}
            <h3>{item.title}</h3>
            {item.category_status === "pending" && <small>Onay bekliyor</small>}
            {item.category_status === "rejected" && <small>Kategori reddedildi</small>}
            <small>
              {item.category} · {item.level} · {item.mode}{" "}
              {wanted && "· " + item.priority}
            </small>
            <p>{item.description}</p>
          </div>
          <div className="row">
            <button
              aria-label="Düzenle"
              onClick={() => {
                set(item);
                edit(i);
              }}
            >
              <Pencil />
            </button>
            <button aria-label="Sil" onClick={() => setDeleting(i)}>
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const advance = e.nativeEvent.submitter?.value === "continue";
          if (advance && untouched) return go(next.slice(1));
          const entry = {
            ...draft,
            title: draft.title.trim(),
            description: draft.description.trim(),
          };
          if (!entry.title || !entry.description) return;
          if (apiBase) {
            if (!entry.categoryId && (entry.newCategory?.trim().length ?? 0) < 2) return setCategoryError("Bir kategori seç veya yeni kategori adı yaz.");
            if (entry.newCategory?.trim() && [...entry.description].length < 70) {
              return setCategoryError("Kategori onayı için açıklama en az 70 karakter olmalı.");
            }
            if (!(await saveRemote(index, entry))) return;
            resetEditor();
          } else
            save(
              index === -1
                ? [...list, { ...entry, id: crypto.randomUUID() }]
                : list.map((item, i) => (i === index ? entry : item)),
            );
          if (advance) go(next.slice(1));
        }}
      >
        <ListingFields draft={draft} set={(value) => { setCategoryError(""); set(value); }} wanted={wanted} errors={{ category: categoryError }} />
        <button
          className="btn outline"
          disabled={busy || !draft.description.trim()}
        >
          <Plus />
          {index >= 0
            ? "Değişiklikleri kaydet"
            : wanted
              ? "İhtiyaç ekle"
              : "Yeni hizmet ekle"}
        </button>
        <small>
          Birden fazla kayıt için her birini ayrı ekle. Kaydet ve devam et, son
          doldurduğun formu da kaydeder.
        </small>
        <div className="row between">
          <a href={wanted ? "#/basla/2" : "#/basla/1"}>Geri</a>
          <button type="button" disabled={busy} onClick={() => go("/")}>
            Daha sonra tamamla
          </button>
          <button
            className="btn"
            type="submit"
            value="continue"
            disabled={busy}
            formNoValidate={untouched}
          >
            Kaydet ve devam et
          </button>
        </div>
      </form>
    </>
  );
}
export function Onboarding({ step }) {
  const { profile: p, setProfile: set, notify, saveProfile, saveProfilePhoto } = useApp();
  const [busy, setBusy] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoFailure, setPhotoFailure] = useState(null);
  const catalog = p.cityCatalogue?.length ? p.cityCatalogue : null;
  const cityId = catalog?.find((city) => city.name === p.city)?.id;
  const [districtRetry, setDistrictRetry] = useState(0);
  const districts = useApiData(async () => {
    if (!cityId || step !== 1) return null;
    const rows = await fetchDistricts(cityId);
    return { cityId, names: rows.map((district) => district.name) };
  }, [cityId, step, districtRetry]);
  const districtNames = districts.data?.cityId === cityId ? districts.data?.names : undefined;
  const districtStatus = !cityId ? "" : districts.error
    ? "İlçeler yüklenemedi"
    : !districtNames ? "İlçeler yükleniyor…" : "";
  if (!Number.isInteger(step) || step < 1 || step > 4)
    return <a href="#/basla">Baştan başla</a>;
  const next = "#/basla/" + (step + 1);
  const cannotSave = busy || readingPhoto || (!!apiBase && !p.name.trim());
  const details = JSON.stringify([p.name.trim(), p.bio, p.city, p.district]);
  async function finishIntroduction(destination, skipPhoto = false) {
    setBusy(true);
    try {
      if (apiBase && photoFailure?.details !== details) await saveProfile();
      if (apiBase && p.image?.startsWith("data:image/")) {
        if (skipPhoto) {
          set((old) => ({ ...old, image: old.serverAvatar || "" }));
        } else {
          try {
            await saveProfilePhoto();
          } catch (error) {
            setPhotoFailure({ details, destination, message: error.message });
            return;
          }
        }
      }
      go(destination);
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="narrow paper pad stack">
      <small>Adım {step} / 4</small>
      <progress value={step} max={4} />
      <h1>{steps[step - 1]}</h1>
      {step === 1 && (
        <>
          <Avatar p={p} />
          <label>
            Profil fotoğrafı (isteğe bağlı)
            <input
              type="file"
              name="avatar"
              accept="image/png,image/jpeg,image/webp"
              disabled={readingPhoto || busy}
              onChange={async (event) => {
                const file = event.target.files[0];
                if (!file) return;
                event.target.value = "";
                if (
                  !file.size || file.size > 20000000 ||
                  !["image/png", "image/jpeg", "image/webp"].includes(file.type)
                ) {
                  return notify("En fazla 20 MB boyutunda JPG, PNG veya WebP seç.");
                }
                setReadingPhoto(true);
                try {
                  const image = await avatarPreview(file);
                  setPhotoFailure(null);
                  set((old) => ({ ...old, image }));
                } catch {
                  notify("Fotoğraf okunamadı. Başka bir dosya seç veya fotoğrafsız devam et.");
                } finally {
                  setReadingPhoto(false);
                }
              }}
            />
          </label>
          {photoFailure && (
            <div className="stack">
              <p role="alert" className="error">
                {photoFailure.details === details && "Profilin kaydedildi. "}
                Fotoğraf yüklenemedi. {photoFailure.message}
              </p>
              <div className="row">
                <button className="btn outline" disabled={cannotSave}
                  onClick={() => finishIntroduction(photoFailure.destination)}>
                  Fotoğrafı tekrar yükle
                </button>
              </div>
            </div>
          )}
          <label>
            Ad soyad
            <input
              maxLength={80}
              name="name"
              autoComplete="name"
              value={p.name}
              onChange={(e) => set({ ...p, name: e.target.value })}
            />
          </label>
          <label>
            Hakkında
            <textarea
              maxLength={300}
              name="bio"
              value={p.bio}
              onChange={(e) => set({ ...p, bio: e.target.value })}
            />
            {p.bio.length}/300
          </label>
          <Place p={p} set={set} cityOptions={catalog?.map((city) => city.name)}
            districtOptions={catalog ? districtNames ?? [] : undefined}
            districtStatus={districtStatus} />
          {cityId && districts.error && (
            <button className="link" onClick={() => setDistrictRetry((n) => n + 1)}>
              İlçeleri tekrar yükle
            </button>
          )}
          <small>
            {apiBase
              ? "Kaydettiğin fotoğraf ve konum profilinde görünür."
              : "Yakınındaki yüz yüze hizmetleri göstermek için konumunu kullanırız. Demo listesinde dört il yer alıyor."}
          </small>
        </>
      )}
      {(step === 2 || step === 3) && (
        <Listings kind={step === 2 ? "offered" : "wanted"} next={next} />
      )}
      {step === 1 ? (
        <div className="row between">
          <button disabled={cannotSave} onClick={() => finishIntroduction("/", true)}>
            Daha sonra tamamla
          </button>
          {apiBase && !photoFailure && p.image?.startsWith("data:image/") && (
            <button className="link" disabled={cannotSave}
              onClick={() => finishIntroduction(next.slice(1), true)}>
              Fotoğrafsız devam et
            </button>
          )}
          <button
            className="btn"
            disabled={cannotSave}
            onClick={() => finishIntroduction(next.slice(1), Boolean(photoFailure))}
          >
            {busy ? "Kaydediliyor…" : photoFailure ? "Fotoğrafsız devam et" : "Kaydet ve devam et"}
          </button>
        </div>
      ) : (
        step === 4 && (
          <>
            <div className="soft-blue round pad center">
              <PartyPopper className="large" />
              <h2>{p.name}</h2>
              {locationText(p)}
              <p>{p.bio}</p>
              <a className="link" href="#/basla">
                Profili düzenle
              </a>
            </div>
            {["offered", "wanted"].map((key, i) => (
              <div key={key}>
                <h3>{i ? "İhtiyaçlarım" : "Hizmetlerim"}</h3>
                {p[key].map((x) => x.title).join(", ") ||
                  "Henüz eklenmedi"}{" "}
                <a href={"#/basla/" + (i + 2)} className="link">
                  Düzenle
                </a>
              </div>
            ))}
            {(!p.offered.length || !p.wanted.length || !p.city) && (
              <p>Profilinde eksikler var. Daha sonra tamamlayabilirsin.</p>
            )}
            <a className="btn" href="#/kesfet">
              Keşfetmeye başla
            </a>
            <a href="#/eslesmeler">AI eşleşmelerimi gör</a>
          </>
        )
      )}
    </section>
  );
}
