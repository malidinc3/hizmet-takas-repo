import React, { useEffect, useState } from "react";
import { Failure, Loading, useApp } from "../common";
import { apiRequest } from "../services/api";

export default function CategoryModeration() {
  const { profile } = useApp();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, reload] = useState(0);

  useEffect(() => {
    let current = true;
    apiRequest("/moderation/categories", "GET", undefined, profile.id).then(
      (data) => { if (current) setRows(data); },
      (failure) => { if (current) setError(failure.message); },
    );
    return () => { current = false; };
  }, [version, profile.id]);

  async function decide(id, status) {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/moderation/categories/${id}`, "PATCH", { status }, profile.id);
      reload((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="paper pad stack">
    <h1>Kategori onayları</h1>
    {error && <Failure message={error} />}
    {!rows && !error && <Loading />}
    {rows?.length === 0 && <p>Bekleyen kategori yok.</p>}
    {rows?.map((row) => <article key={row.id} className="row between soft-blue pad round">
      <div className="stack">
        <h3>{row.name}</h3>
        {row.listing_examples?.length > 0 && <ul>{row.listing_examples.map((example, index) => <li key={index}>{example}</li>)}</ul>}
      </div>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => decide(row.id, "approved")}>Onayla</button>
        <button className="btn outline" disabled={busy} onClick={() => decide(row.id, "rejected")}>Reddet</button>
      </div>
    </article>)}
  </section>;
}
