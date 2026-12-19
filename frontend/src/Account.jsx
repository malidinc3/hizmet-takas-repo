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
import { go, photo, locationText } from "./data";
import ListingFields from "./components/ListingFields";
import { emptyListing } from "./services/listingService";
import { useApp, Place, Avatar, Modal } from "./common";
function Password({ label, value, set }) {
  const [visible, toggle] = useState(false);
  return (
    <label>
      {label}
      <div className="password">
        <input
          autoComplete="off"
          type={visible ? "text" : "password"}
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
import { apiBase, apiRequest, emailCodeAuth, localActors } from "./services/api";

export function Auth({ path, afterLogin = "/" }) {
  return emailCodeAuth
    ? <EmailCodeAccount path={path} afterLogin={afterLogin} />
    : <DemoAccount path={path} afterLogin={afterLogin} />;
}

function EmailCodeAccount({ path, afterLogin }) {
  const { login } = useApp();
  const signup = path === "uye";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(operation) {
    setBusy(true);
    setError("");
    try { await operation(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }

  function requestCode(event) {
    event.preventDefault();
    return run(async () => {
      const payload = { email: email.trim(), ...(signup && { name: name.trim() }) };
      const result = await apiRequest("/auth/email-code/request", "POST", payload);
      setChallenge(result.challenge_id);
      setCode("");
    });
  }

  function confirmCode(event) {
    event.preventDefault();
    return run(async () => {
      const session = await apiRequest("/auth/email-code/confirm", "POST", {
        challenge_id: challenge,
        code,
      });
      await login(false, undefined, session.access_token);
      go(signup ? "/basla" : afterLogin);
    });
  }

  if (!signup && path !== "giris") return (
    <section className="narrow paper pad stack">
      <h1>E-posta koduyla giriş</h1>
      <a className="btn" href="/#/giris">Giriş ekranına dön</a>
    </section>
  );

  return <section className="two account">
    <div className="mint round pad stack">
      <h2>Yetenekler buluşur, hayat kolaylaşır.</h2>
      <img className="fill" src={photo(signup ? 7 : 9)} alt="Topluluk" />
    </div>
    <div className="paper pad stack">
      <h1>{challenge ? "E-postanı doğrula" : signup ? "Topluluğumuza katıl!" : "Tekrar hoş geldin!"}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {challenge ? <form onSubmit={confirmCode} className="stack">
        <p>{email} adresine gönderilen 6 haneli kodu gir.</p>
        <label>Doğrulama kodu
          <input value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required
            onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ""))} />
        </label>
        <button className="btn" disabled={busy || code.length !== 6}>{busy ? "Doğrulanıyor…" : "Kodu doğrula"}</button>
        <button type="button" className="link" disabled={busy} onClick={requestCode}>Kodu tekrar gönder</button>
        <button type="button" className="link" disabled={busy} onClick={() => {
          setChallenge(null);
          setError("");
        }}>E-posta adresini değiştir</button>
      </form> : <form onSubmit={requestCode} className="stack">
        {signup && <label>Ad soyad
          <input value={name} maxLength={100} autoComplete="name" required onChange={(event) => setName(event.target.value)} />
        </label>}
        <label>E-posta
          <input type="email" value={email} maxLength={254} autoComplete="email" required onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button className="btn" disabled={busy || (signup && !name.trim())}>{busy ? "Kod gönderiliyor…" : "E-postama kod gönder"}</button>
        <a href={signup ? "#/giris" : "#/uye"}>{signup ? "Zaten hesabın var mı? Giriş yap" : "Hesabın yok mu? Üye ol"}</a>
      </form>}
    </div>
  </section>;
}

function DemoAccount({ path, afterLogin = "/" }) {
  const { profile, setProfile, notify, login } = useApp();
  const [email, setEmail] = useState(
      (apiBase && sessionStorage.getItem("verificationEmail")) ||
        profile.email ||
        "",
    ),
    [name, setName] = useState(profile.name || ""),
    [pw, setPw] = useState(""),
    [again, setAgain] = useState(""),
    [state, setState] = useState(""),
    [remember, setRemember] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const token =
    location.pathname === "/verify-email" &&
    new URLSearchParams(location.hash.slice(1)).get("token");
  const signup = path === "uye",
    signin = path === "giris",
    verify = path === "dogrula",
    reset = path === "yenile",
    forgot = path === "unuttum";
  const checks = [
      ["8 karakter", pw.length >= 8],
      ["Bir büyük harf", /\p{Lu}/u.test(pw)],
      ["Bir rakam", /\d/.test(pw)],
    ],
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
    unuttum: "Yenileme bağlantısı gönder",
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
  function resend() {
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
            required
            value={email}
            placeholder="ornek@example.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {!forgot && !apiBase && (
        <Password
          label={reset ? "Yeni şifre" : "Şifre"}
          value={pw}
          set={setPw}
        />
      )}
      {!apiBase && (signup || reset) && (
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
          <Password label="Şifre tekrarı" value={again} set={setAgain} />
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
          <div className="row">
            {["Kullanım koşulları", "Gizlilik", "KVKK"].map((t) => (
              <button
                type="button"
                className="link"
                key={t}
                onClick={() =>
                  notify(
                    "Metin henüz hazırlanmadı. Bu onay sadece demo içindir.",
                    t,
                  )
                }
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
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
          (!apiBase && (signup || reset) && (strength < 3 || pw !== again))
        }
      >
        {actions[path]}
      </button>
      {reset && (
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
            Bu adresle kayıtlı bir hesap varsa şifre yenileme bağlantısı
            gönderilir.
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
              Demo bağlantısını aç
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
              login();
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
  if (apiBase && signin)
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
  if (apiBase && signup && !localActors)
    form = <p>Üyelik henüz kullanıma açık değil.</p>;
  if (apiBase && (forgot || reset))
    form = <p>Şifre yenileme henüz kullanıma açık değil.</p>;
  if (apiBase && verify)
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
  return (
    <section className={signin || signup ? "two account" : "narrow"}>
      {(signin || signup) && (
        <div className="mint round pad stack">
          <h2>Yetenekler buluşur, hayat kolaylaşır.</h2>
          <img className="fill" src={photo(signup ? 7 : 9)} alt="Topluluk" />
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
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {form}
      </div>
    </section>
  );
}
const steps = [
  "Seni tanıyalım!",
  "Yeteneklerini paylaş",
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
            <button onClick={() => setDeleting(null)}>Vazgeç</button>
          </div>
        </Modal>
      )}
      {list.map((item, i) => (
        <div
          className={"round pad row between " + (wanted ? "lilac" : "mint")}
          key={i}
        >
          <div>
            <h3>{item.title}</h3>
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
          if (!(apiBase ? entry.skill_id : entry.title) || !entry.description)
            return;
          if (apiBase) {
            if (!(await saveRemote(index, entry))) return;
            resetEditor();
          } else
            save(
              index === -1
                ? [...list, entry]
                : list.map((item, i) => (i === index ? entry : item)),
            );
          if (advance) go(next.slice(1));
        }}
      >
        <ListingFields draft={draft} set={set} wanted={wanted} />
        <button
          className="btn outline"
          disabled={busy || !draft.description.trim()}
        >
          <Plus />
          {index >= 0
            ? "Değişiklikleri kaydet"
            : wanted
              ? "İhtiyaç ekle"
              : "Hizmet ekle"}
        </button>
        <small>
          Birden fazla kayıt için her birini ayrı ekle. Kaydet ve devam et, son
          doldurduğun formu da kaydeder.
        </small>
        <div className="row between">
          <a href={wanted ? "#/basla/2" : "#/basla/1"}>Geri</a>
          <a href={next}>Adımı atla</a>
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
  const { profile: p, setProfile: set, notify, saveProfile } = useApp();
  const [busy, setBusy] = useState(false);
  if (!Number.isInteger(step) || step < 1 || step > 4)
    return <a href="#/basla">Baştan başla</a>;
  const next = "#/basla/" + (step + 1);
  return (
    <section className="narrow paper pad stack">
      <div className="row between">
        <small>Adım {step} / 4</small>
        <a href="#/">Daha sonra tamamla</a>
      </div>
      <progress value={step} max={4} />
      <h1>{steps[step - 1]}</h1>
      {step === 1 && (
        <>
          <Avatar p={p} />
          {!apiBase && (
            <label>
              Profil fotoğrafı (isteğe bağlı)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files[0];
                  if (!f) return;
                  if (
                    f.size > 3000000 ||
                    !["image/png", "image/jpeg", "image/webp"].includes(f.type)
                  )
                    return notify("3 MB altında JPG, PNG veya WebP seç.");
                  const reader = new FileReader();
                  reader.onload = () =>
                    set((old) => ({ ...old, image: reader.result }));
                  reader.readAsDataURL(f);
                }}
              />
            </label>
          )}
          <label>
            Ad soyad
            <input
              maxLength={80}
              value={p.name}
              onChange={(e) => set({ ...p, name: e.target.value })}
            />
          </label>
          <label>
            Hakkında
            <textarea
              maxLength={300}
              value={p.bio}
              onChange={(e) => set({ ...p, bio: e.target.value })}
            />
            {p.bio.length}/300
          </label>
          {!apiBase && (
            <>
              <Place p={p} set={set} />
              <small>
                Yakınındaki yüz yüze hizmetleri göstermek için konumunu
                kullanırız. Demo listesinde dört il yer alıyor.
              </small>
            </>
          )}
        </>
      )}
      {(step === 2 || step === 3) && (
        <Listings kind={step === 2 ? "offered" : "wanted"} next={next} />
      )}
      {step === 1 ? (
        <div className="row between">
          <a href={next}>Adımı atla</a>
          {apiBase ? (
            <button
              className="btn"
              disabled={busy || !p.name.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  await saveProfile();
                  go(next.slice(1));
                } catch (error) {
                  notify(error.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Kaydet ve devam et
            </button>
          ) : (
            <a className="btn" href={next}>
              Kaydet ve devam et
            </a>
          )}
        </div>
      ) : (
        step === 4 && (
          <>
            <div className="lilac round pad center">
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
