import React, { useState } from "react";
import { Loaded, useCommunityRequest } from "./CommunityTools";
import { useApiData } from "../services/community";

export default function Research() {
  const { actor, request, act, busy, error, version } = useCommunityRequest();
  const [study, setStudy] = useState("");
  const [instrument, setInstrument] = useState("");
  const [participant, setParticipant] = useState(null);
  const [session, setSession] = useState(null);
  const [message, setMessage] = useState("");
  const studies = useApiData(() => request("/research/studies"), [actor]);
  const tasks = useApiData(() => study ? request(`/research/studies/${study}/tasks`) : Promise.resolve([]), [actor, study]);
  const instruments = useApiData(() => request("/research/survey-instruments"), [actor]);
  const items = useApiData(() => instrument ? request(`/research/survey-instruments/${instrument}/items`) : Promise.resolve([]), [actor, instrument]);
  const results = useApiData(() => study ? request(`/research/studies/${study}/results`) : Promise.resolve(null), [actor, study, version]);
  const submit = (operation) => (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setMessage("");
    act(async () => { await operation(values); form.reset(); });
  };
  return <section className="paper pad stack">
    <h1>Araştırma kayıtları</h1>
    {error && <p role="alert" className="error">{error}</p>}
    {message && <p role="status">{message}</p>}
    <Loaded result={studies} empty="Tanımlanmış araştırma çalışması yok.">{(rows) => <label>Çalışma<select value={study} onChange={(e) => {
      setStudy(e.target.value); setParticipant(null); setSession(null); setInstrument(""); setMessage("");
    }}><option value="">Seçiniz</option>{rows.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}</Loaded>
    {!!study && <>
      <form className="stack" onSubmit={submit(async (data) => {
        const row = await request("/research/participants", "POST", { study_id: Number(study), participant_code: data.code, consent_version: data.consent, consent_confirmed: true });
        setParticipant(row); setSession(null); setMessage(`Katılımcı kaydedildi. Katılımcı numarası ${row.id}.`);
      })}>
        <div className="two"><label>Katılımcı kodu<input name="code" required maxLength={80} /></label><label>Rıza metni sürümü<input name="consent" required maxLength={80} /></label></div>
        <label className="row"><input type="checkbox" required /> Katılımcının rızasını aldım</label><button className="btn outline" disabled={busy}>Katılımcıyı kaydet</button>
      </form>
      <form className="stack" onSubmit={submit(async (data) => {
        const row = await request("/research/sessions", "POST", { participant_id: Number(data.participantId), prototype_version: data.version });
        setSession(row); setParticipant({ id: Number(data.participantId) }); setMessage(`Oturum ${row.id} başladı.`);
      })}>
        <div className="two"><label>Katılımcı numarası<input key={participant?.id} name="participantId" type="number" min="1" required defaultValue={participant?.id} /></label><label>Prototip sürümü<input name="version" required maxLength={80} /></label></div>
        <button className="btn outline" disabled={busy}>Oturum başlat</button>
      </form>
      {participant && <button className="link" disabled={busy} onClick={() => act(async () => {
        await request(`/research/participants/${participant.id}/withdraw`, "POST"); setParticipant(null); setSession(null); setMessage("Rıza geri çekildi.");
      })}>Katılımcının rızasını geri çek</button>}
      {session && <>
        <h2>Oturum {session.id}</h2>
        <Loaded result={tasks} empty="Bu çalışmada görev tanımı yok.">{(rows) => <form className="stack" onSubmit={submit(async (data) => {
          await request(`/research/sessions/${session.id}/attempts`, "POST", { task_id: Number(data.task), outcome: data.outcome, elapsed_seconds: Number(data.seconds) }); setMessage("Görev sonucu kaydedildi.");
        })}>
          <label>Görev<select name="task" required>{rows.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
          <div className="two"><label>Sonuç<select name="outcome"><option value="success">Başarılı</option><option value="failure">Başarısız</option><option value="abandoned">Bıraktı</option></select></label><label>Süre (saniye)<input name="seconds" type="number" min="0" max="86400" required /></label></div>
          <button className="btn outline" disabled={busy}>Görev sonucunu kaydet</button>
        </form>}</Loaded>
        <Loaded result={instruments} empty="Tanımlanmış anket yok.">{(rows) => <label>Anket<select value={instrument} onChange={(e) => setInstrument(e.target.value)}><option value="">Seçiniz</option>{rows.map((row) => <option value={row.id} key={row.id}>{row.title} ({row.version})</option>)}</select></label>}</Loaded>
        {!!instrument && <Loaded result={items}>{(rows) => <form className="stack" key={instrument} onSubmit={submit(async (data) => {
          await request(`/research/sessions/${session.id}/surveys`, "POST", { instrument_id: Number(instrument), answers: Object.fromEntries(rows.map((row) => [row.id, Number(data[row.id])])) }); setMessage("Anket kaydedildi.");
        })}>
          {rows.map((row) => <label key={row.id}>{row.prompt}<input name={String(row.id)} type="number" required min={row.min_value} max={row.max_value} /></label>)}
          <button className="btn outline" disabled={busy}>Anketi kaydet</button>
        </form>}</Loaded>}
        <button className="btn" disabled={busy} onClick={() => act(async () => {
          await request(`/research/sessions/${session.id}/finish`, "POST"); setSession(null); setInstrument(""); setMessage("Oturum kapatıldı.");
        })}>Oturumu bitir</button>
      </>}
      <form className="stack" onSubmit={submit(async (data) => {
        await request("/research/match-trials", "POST", { study_id: Number(study), scenario_code: data.scenario, outcome: data.outcome, score: data.score === "" ? null : Number(data.score) }); setMessage("Deneme sonucu kaydedildi.");
      })}>
        <h2>Eşleşme denemesi</h2><div className="two"><label>Senaryo kodu<input name="scenario" required maxLength={80} /></label><label>Sonuç<input name="outcome" required maxLength={80} /></label></div><label>Puan<input name="score" type="number" step="0.01" min="0" max="100" /></label><button className="btn outline" disabled={busy}>Denemeyi kaydet</button>
      </form>
      <Loaded result={results}>{(data) => <>
        <h2>Kayıtlı sonuçlar</h2>
        <ul>{data.attempts.map((row) => <li key={row.id}>Görev {row.task_id}, oturum {row.session_id} · {row.outcome}</li>)}</ul>
        <ul>{data.match_trials.map((row) => <li key={row.id}>{row.scenario_code} · {row.outcome}{row.score != null ? ` · ${row.score}` : ""}</li>)}</ul>
        <ul>{data.survey_answers.map((row) => <li key={`${row.submission_id}-${row.item_id}`}>Anket {row.submission_id}, madde {row.item_id} · {row.answer_value}</li>)}</ul>
      </>}</Loaded>
    </>}
  </section>;
}
