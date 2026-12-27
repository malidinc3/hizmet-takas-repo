import React, { useEffect, useState } from "react";
import {
  ArrowUpRight, Ban, Bell, Check, CircleCheck, Eye, KeyRound, LogOut, Mail,
  Monitor, Pencil, ShieldCheck, Trash2, UserRound,
} from "lucide-react";
import Tabs from "../components/Tabs";
import { Avatar, Failure, Modal, useApp } from "../common";
import { CodeField, Password, passwordChecks } from "../Account";
import { people } from "../data";
import { apiBase, apiRequest, emailCodeAuth } from "../services/api";
import { removeProfileDetails } from "../services/localProfileDetails";
import { useApiData } from "../services/community";
import { categories, readPreferences, savePreferences } from "../services/noticePreferences";
import "./settings.css";

const tabs = [
  { name: "Hesap", icon: UserRound },
  { name: "Güvenlik", icon: ShieldCheck },
  { name: "Gizlilik", icon: Eye },
  { name: "Engellenen kullanıcılar", icon: Ban },
  { name: "Bildirim tercihleri", icon: Bell },
];

function Card({ title, children }) {
  return <section className="settings-card">
    <h2>{title}</h2>
    {children}
  </section>;
}

function Row({ icon: Icon, title, detail, children }) {
  return <div className="settings-row">
    <div className="settings-info">
      {Icon && <Icon size={21} aria-hidden="true" />}
      <div><h3>{title}</h3>{detail && <p>{detail}</p>}</div>
    </div>
    {children}
  </div>;
}

function Status({ active, children }) {
  return <span className={active ? "settings-tag verified" : "settings-tag"}>
    {active && <CircleCheck size={15} aria-hidden="true" />}{children}
  </span>;
}

function ActionDialog({ title, close, submit, action, disabled, danger = false, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(event) {
    event.preventDefault();
    if (busy || disabled) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure.status ? failure.message : "İşlem tamamlanamadı. Lütfen tekrar dene.");
    } finally {
      setBusy(false);
    }
  }
  return <Modal title={title} close={() => !busy && close()}>
    <form className="stack" onSubmit={run} aria-busy={busy}>
      <fieldset className="stack" disabled={busy}>{children}</fieldset>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="settings-actions">
        <button className="btn white" type="button" disabled={busy} onClick={close}>Vazgeç</button>
        <button type="submit" className={danger ? "btn danger-btn" : "btn"} disabled={busy || disabled}>{busy ? "İşleniyor…" : submit}</button>
      </div>
    </form>
  </Modal>;
}

function EmailDialog({ close, onReset }) {
  const { profile } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState("");
  const [previous, setPrevious] = useState("");
  const [code, setCode] = useState("");
  async function submit() {
    if (!challenge) {
      const result = await apiRequest("/users/me/email/request", "POST", {
        email: email.trim(), current_password: password,
      });
      setPassword("");
      setChallenge(result.challenge_id);
      return;
    }
    await apiRequest("/users/me/email/confirm", "POST", {
      challenge_id: challenge, previous_code: previous, code,
    });
    sessionStorage.removeItem("verificationEmail");
    removeProfileDetails(profile).catch(() => {});
    onReset("E-posta adresin güncellendi. Yeni adresinle giriş yap.");
  }
  return <ActionDialog title="E-posta adresini değiştir" close={close} action={submit}
    submit={challenge ? "Adresi doğrula" : "Kodları gönder"}
    disabled={challenge ? previous.length !== 6 || code.length !== 6 : !password || email.trim().toLowerCase() === profile.email}>
    {challenge ? <>
      <p>Her iki adrese gönderilen kodları 10 dakika içinde gir.</p>
      <CodeField label={"Mevcut adres · " + profile.email} name="previous_code" code={previous} setCode={setPrevious} />
      <CodeField label={"Yeni adres · " + email} code={code} setCode={setCode} />
    </> : <>
      <p>Mevcut ve yeni adresine ayrı kodlar göndereceğiz. Değişiklikten sonra tüm oturumların kapanacak.</p>
      <label>Yeni e-posta adresi<input required type="email" autoComplete="email" maxLength={254}
        value={email} onChange={event => setEmail(event.target.value)} /></label>
      <Password label="Mevcut şifre" current value={password} set={setPassword} />
    </>}
  </ActionDialog>;
}

function CloseDialog({ close, onReset }) {
  const { profile } = useApp();
  const [password, setPassword] = useState("");
  const [confirmed, confirm] = useState(false);
  async function submit() {
    await apiRequest("/users/me/close", "POST", { current_password: password, confirmed });
    sessionStorage.removeItem("verificationEmail");
    removeProfileDetails(profile).catch(() => {});
    onReset("Hesabın kapatıldı. Tüm oturumların sonlandırıldı.");
  }
  return <ActionDialog title="Hesabını kapat" action={submit} close={close}
    submit="Hesabımı kapat" danger disabled={!confirmed || !password}>
    <p>Profil bilgilerin ve portföyün kaldırılır. İlanların arşivlenir. Geçmiş takasların, mesajların ve yorumların “Kapalı hesap” adıyla kalır.</p>
    <Password label="Mevcut şifre" current value={password} set={setPassword} />
    <label className="row"><input type="checkbox" checked={confirmed} onChange={e => confirm(e.target.checked)} />
      Hesabımı kalıcı olarak kapatmayı onaylıyorum.</label>
  </ActionDialog>;
}

function AccountPanel({ toast, settings, onReset }) {
  const { profile, setProfile } = useApp();
  const [name, setName] = useState(profile.name);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState("");
  const verified = settings?.email_verified;
  const enabled = emailCodeAuth && verified && settings.has_password;
  async function save() {
    const change = { name: name.trim() };
    const updated = apiBase ? await apiRequest("/users/me", "PATCH", change, profile.id) : change;
    setProfile(old => ({ ...old, name: updated.name }));
    setEditing(false);
    toast(apiBase ? "Hesap bilgilerin güncellendi." : "Demo profilin güncellendi.");
  }
  return <>
    <Card title="Kişisel bilgiler">
      <div className="settings-row identity">
        <div className="settings-info">
          <Avatar p={profile} size={76} />
          <div>
            <h3>{profile.name || "Ad soyad belirtilmedi"}</h3>
            <a href="#/basla">Profili düzenle <ArrowUpRight size={16} /></a>
          </div>
        </div>
        <button className="btn" onClick={() => { setName(profile.name); setEditing(true); }}>
          <Pencil size={16} /> Bilgileri düzenle
        </button>
      </div>
      <Row icon={Mail} title="E-posta adresi" detail={profile.email || "Belirtilmedi"}>
        <div className="row">
          <Status active={verified}>{verified ? "Doğrulandı" : verified === false ? "Doğrulanmadı" : apiBase ? "Durum bilinmiyor" : "Demo hesabı"}</Status>
          {enabled && <button className="link" onClick={() => setDialog("email")}>E-postayı değiştir</button>}
        </div>
      </Row>
    </Card>
    <Card title="Hesabı kapat">
      <div className="settings-row">
        <p>{enabled ? "Profilin kaldırılır. Geçmiş takasların ve mesajların korunur." : "Hesap kapatmak için doğrulanmış, şifreli bir hesap gerekiyor."}</p>
        <button className="btn danger" disabled={!enabled} onClick={() => setDialog("close")}><Trash2 size={17} /> Hesabımı kapat</button>
      </div>
    </Card>
    {editing && <ActionDialog title="Bilgileri düzenle" close={() => setEditing(false)} submit="Kaydet"
      disabled={!name.trim() || name.trim() === profile.name} action={save}>
      <label>Ad soyad<input autoComplete="name" value={name} required maxLength={100}
        onChange={event => setName(event.target.value)} /></label>
      {!name.trim() && <small className="error">Ad soyad boş bırakılamaz.</small>}
      <label>E-posta adresi<input type="email" value={profile.email || ""} readOnly /></label>
      {enabled ? <button type="button" className="link" onClick={() => { setEditing(false); setDialog("email"); }}>E-postayı değiştir</button>
        : <small>Bu hesapta e-posta adresi değiştirilemiyor.</small>}
    </ActionDialog>}
    {dialog === "email" && <EmailDialog close={() => setDialog("")} onReset={onReset} />}
    {dialog === "close" && <CloseDialog close={() => setDialog("")} onReset={onReset} />}
  </>;
}

function PasswordDialog({ email, close, onReset, direct }) {
  const [current, setCurrent] = useState("");
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const checks = passwordChecks(password);
  const ready = (direct ? current && current !== password : code.length === 6) &&
    checks.every(([, ok]) => ok) && password === again;
  async function submit() {
    if (direct) {
      await apiRequest("/users/me/password", "POST", { current_password: current, password });
      onReset();
      return;
    }
    if (!challenge) {
      const data = await apiRequest("/auth/password/reset/request", "POST", { email });
      setChallenge(data.challenge_id);
      return;
    }
    await apiRequest("/auth/password/reset/confirm", "POST", { challenge_id: challenge, code, password });
    sessionStorage.removeItem("resetChallenge");
    onReset();
  }
  return <ActionDialog title="Şifreyi değiştir" close={close} action={submit}
    submit={direct || challenge ? "Şifreyi değiştir" : "Doğrulama kodu gönder"} disabled={Boolean((direct || challenge) && !ready)}>
    {!direct && !challenge ? <p>Kimliğini doğrulamak için {email} adresine bir kod göndereceğiz. Şifren değiştiğinde tüm oturumların kapatılacak.</p> : <>
      {direct ? <>
        <small>Şifren değiştiğinde tüm oturumların kapanacak.</small>
        <Password label="Mevcut şifre" current value={current} set={setCurrent} />
      </> : <>
        <small>{email} adresine gönderilen 6 haneli kodu gir.</small>
        <CodeField code={code} setCode={setCode} />
      </>}
      <Password label="Yeni şifre" value={password} set={setPassword} />
      {direct && current && current === password && <small className="error">Yeni şifren farklı olmalı.</small>}
      <small aria-live="polite">{checks.map(([text, ok], index) =>
        <span className={ok ? "ok" : ""} key={text}>{ok ? "✓ " : "○ "}{index ? text : "8–128 karakter"}</span>)}</small>
      <Password label="Yeni şifre tekrarı" value={again} set={setAgain} confirmation />
      <small aria-live="polite" className={again === password ? "ok" : "error"}>
        {again && (again === password ? "Şifreler eşleşiyor" : "Şifreler eşleşmiyor")}
      </small>
    </>}
  </ActionDialog>;
}

function SecurityPanel({ logout, onReset, settings }) {
  const { profile } = useApp();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const enabled = emailCodeAuth && profile.email;
  const direct = enabled && settings?.email_verified && settings.has_password;
  return <>
    <Card title="Şifre">
      <Row icon={KeyRound} title="Şifre değişikliği" detail={direct ? "Mevcut şifreni girerek yeni şifre belirle." : enabled
        ? "Kimliğini e-posta adresine gönderilen kodla doğrula."
        : "Şifre değişikliği için e-posta doğrulamalı bir hesap gerekiyor."}>
        <button className="btn" disabled={!enabled} onClick={() => setEditing(direct ? "direct" : "code")}>Şifreyi değiştir</button>
      </Row>
      {direct && <button className="link" onClick={() => setEditing("code")}>Şifremi unuttum</button>}
    </Card>
    <Card title="Mevcut oturum">
      <Row icon={Monitor} title="Bu tarayıcı" detail={profile.email || profile.name}>
        <Status active>{emailCodeAuth ? "Aktif oturum" : "Demo oturumu"}</Status>
      </Row>
      <button className="btn outline" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await logout(); } finally { setBusy(false); }
      }}><LogOut size={17} />{busy ? "Çıkış yapılıyor…" : "Çıkış yap"}</button>
    </Card>
    {editing && <PasswordDialog direct={editing === "direct"} email={profile.email} close={() => setEditing(false)} onReset={onReset} />}
  </>;
}

function PrivacyPanel({ settings, update, toast }) {
  const { profile } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await update({ show_location: !settings.show_location });
      toast("Konum tercihin kaydedildi.");
    } catch (failure) {
      setError(failure.status ? failure.message : "Konum tercihin kaydedilemedi.");
    } finally { setBusy(false); }
  }
  return <>
    <Card title="Profil görünürlüğü">
      <Row title="Profilde konumu göster" detail={settings
        ? "Profilindeki şehir ve ilçeyi yönet. İlanlarında belirttiğin hizmet şehri görünür kalır."
        : "Bu oturumda konum görünürlüğü değiştirilemiyor."}>
        {settings ? <button type="button" className="settings-switch" role="switch" aria-label="Profilde konumu göster"
          aria-checked={settings.show_location} disabled={busy} onClick={toggle} /> :
          <Status>{profile.city || profile.district ? "Konum eklendi" : "Belirtilmedi"}</Status>}
      </Row>
      {error && <p role="alert" className="error">{error}</p>}
      <Row title="E-posta adresi" detail="Diğer kullanıcılar profilinde e-posta adresini göremez.">
        <Status active>Gizli</Status>
      </Row>
    </Card>
    <Card title="Yasal bilgiler">
      <div className="settings-row"><a className="link" href="#/gizlilik-politikasi">Gizlilik politikası <ArrowUpRight size={16} /></a></div>
      <div className="settings-row"><a className="link" href="#/kvkk">KVKK bilgilendirmesi <ArrowUpRight size={16} /></a></div>
    </Card>
  </>;
}

function BlockedPanel({ toast }) {
  const { profile, blocked, setBlocked } = useApp();
  const [selected, select] = useState(null);
  const [version, refresh] = useState(0);
  const result = useApiData(async () => {
    const rows = await apiRequest("/blocks", "GET", undefined, profile.id);
    return Promise.all(rows.map(async ({ blocked_id: id }) => {
      const [user, details] = await Promise.all([
        apiRequest("/users/" + id).catch(() => null),
        apiRequest(`/users/${id}/details`).catch(() => null),
      ]);
      return { id, name: user?.name || "Kullanıcı #" + id, image: details?.avatar_url && apiBase + details.avatar_url };
    }));
  }, [profile.id, version]);
  const rows = apiBase ? result.data : blocked.map(id => people[id] || { id, name: "Kullanıcı #" + id });
  async function unblock() {
    const next = blocked.filter(id => id !== selected.id);
    if (apiBase) await apiRequest("/blocks/" + selected.id, "DELETE", undefined, profile.id);
    else sessionStorage.setItem("demoBlocked", JSON.stringify(next));
    setBlocked(next);
    select(null);
    refresh(n => n + 1);
    toast("Engel kaldırıldı.");
  }
  if (result.error) return <Failure message={result.error} retry={() => refresh(n => n + 1)} />;
  return <Card title="Engellenen kullanıcılar">
    {!rows ? <div className="settings-skeleton" role="status" aria-label="Engeller yükleniyor" /> :
      !rows.length ? <div className="settings-empty"><Ban size={28} /><p>Engellediğin kullanıcı yok.</p></div> :
      rows.map(person => <div className="settings-row" key={person.id}>
        <div className="settings-info"><Avatar p={person} size={48} /><div>
          <h3>{person.name}</h3><Status>Engellendi</Status>
        </div></div>
        <button className="btn outline" onClick={() => select(person)}>Engeli kaldır</button>
      </div>)}
    {selected && <ActionDialog title="Engeli kaldırmak istiyor musun?" close={() => select(null)}
      submit="Engeli kaldır" action={unblock}>
      <p>{selected.name} sana yeniden mesaj ve takas teklifi gönderebilir.</p>
    </ActionDialog>}
  </Card>;
}

function Preferences({ toast, settings, update }) {
  const { profile } = useApp();
  const [values, setValues] = useState(() => {
    if (apiBase) return settings?.notifications;
    try { return readPreferences(profile.id); } catch { return null; }
  });
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!values) return <Failure message="Bildirim tercihleri okunamadı." />;
  async function save() {
    setBusy(true);
    try {
      if (apiBase) {
        await update({ notifications: values });
        window.dispatchEvent(new Event("inbox-read"));
      } else savePreferences(profile.id, values);
      setFailed(false);
      toast(apiBase ? "Bildirim tercihlerin hesabına kaydedildi." : "Bildirim tercihlerin bu tarayıcıya kaydedildi.");
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <Card title="Bildirim tercihleri">
    <p>{apiBase ? "Bildirim listende ve zil sayacında görmek istediğin kategorileri seç. Mesaj kutun etkilenmez."
      : "Bu tarayıcıda Bildirimler listesinde görmek istediklerini seç. Zil sayacı tüm okunmamış bildirimleri saymaya devam eder."}</p>
    {categories.map(([key, label]) => <Row key={key} title={label}>
      <button type="button" disabled={busy} className="settings-switch" role="switch" aria-label={label} aria-checked={values[key]}
        onClick={() => setValues(old => ({ ...old, [key]: !old[key] }))} />
    </Row>)}
    {failed && <p role="alert" className="error">Tercihlerin kaydedilemedi. Lütfen tekrar dene.</p>}
    <div className="settings-actions"><button disabled={busy} className="btn" onClick={save}>{busy ? "Kaydediliyor…" : "Tercihleri kaydet"}</button></div>
  </Card>;
}

export function SettingsToast({ message, toast }) {
  useEffect(() => {
    const timer = setTimeout(() => toast(""), 3500);
    return () => clearTimeout(timer);
  }, [message, toast]);
  return <div role="status" className="settings-toast"><Check size={19} />{message}</div>;
}

export default function Settings({ initialTab, logout, onReset, toast }) {
  const { profile } = useApp();
  const [tab, setTab] = useState(initialTab);
  const [version, retry] = useState(0);
  const remote = useApiData(() => apiRequest("/users/me/settings", "GET", undefined, profile.id), [profile.id, version]);
  const [saved, setSaved] = useState(null);
  const settings = saved || (remote.data?.notifications ? remote.data : null);
  async function update(values) {
    const result = await apiRequest("/users/me/settings", "PATCH", values, profile.id);
    setSaved(result);
  }
  const loading = apiBase && !remote.data && !remote.error && tab !== 3;
  return <div className="settings">
    <h1>Hesap ayarları</h1>
    <Tabs label="Hesap ayarları" items={tabs} selected={tab} onSelect={setTab}>
      {remote.error && tab !== 3 && <div role="alert" className="row">Bazı ayarlar yüklenemedi.
        <button className="link" onClick={() => retry(n => n + 1)}>Tekrar dene</button></div>}
      {loading && <div className="settings-skeleton" role="status" aria-label="Ayarlar yükleniyor" />}
      {!loading && tab === 0 && <AccountPanel toast={toast} settings={settings} onReset={onReset} />}
      {!loading && tab === 1 && <SecurityPanel logout={logout} onReset={onReset} settings={settings} />}
      {!loading && tab === 2 && <PrivacyPanel settings={settings} update={update} toast={toast} />}
      {tab === 3 && <BlockedPanel toast={toast} />}
      {!loading && tab === 4 && <Preferences toast={toast} settings={settings} update={update} />}
    </Tabs>
  </div>;
}
