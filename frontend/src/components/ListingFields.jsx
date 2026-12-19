import React, { useId } from "react";
import { categories, levels, modes } from "../data";
import { Select, useApp } from "../common";
import { apiBase } from "../services/api";

export default function ListingFields({
  draft,
  set,
  wanted,
  errors = {},
  management = false,
}) {
  const { profile } = useApp();
  const catalogId = useId();
  const titleLabel = management && wanted ? "Aranan hizmet adı" : "Hizmet adı";
  const titleErrorId = `${catalogId}-error`;
  const change = (key, value) => set({ ...draft, [key]: value });
  const fields = [
    ["mode", "Hizmet biçimi", modes],
    [
      "level",
      wanted ? "Aranan deneyim seviyesi" : "Deneyim seviyesi",
      wanted ? [...levels, "Fark etmez"] : levels,
    ],
    ...(wanted
      ? [["priority", "İhtiyaç önceliği", ["Düşük", "Normal", "Yüksek"]]]
      : []),
  ];
  const error = (key) =>
    errors[key] && (
      <small className="field-error" role="alert" id={key === "title" ? titleErrorId : undefined}>
        {errors[key]}
      </small>
    );
  return (
    <>
      <label>
        {titleLabel}
        <input
          aria-label={titleLabel}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? titleErrorId : undefined}
          required
          maxLength={100}
          pattern={String.raw`.*\S.*`}
          list={apiBase ? catalogId : undefined}
          value={draft.title}
          onChange={(e) => change("title", e.target.value)}
        />
        {error("title")}
      </label>
      {apiBase && <datalist id={catalogId}>
        {profile.skills?.map((skill) => <option key={skill.id} value={skill.name} />)}
      </datalist>}
      {apiBase && (
        <small>
          Kategori, hizmet biçimi ve diğer ek seçenekler bu tarayıcıda saklanır.
        </small>
      )}
      <div>
        <Select
          required={!apiBase}
          label="Kategori"
          items={categories}
          value={draft.category || ""}
          onChange={(v) => change("category", v)}
        />
        {error("category")}
      </div>
      <label>
        Açıklama
        <textarea
          required
          maxLength={500}
          value={draft.description}
          onChange={(e) => {
            e.target.setCustomValidity(
              e.target.value && !e.target.value.trim() ? "Açıklama gir." : "",
            );
            change("description", e.target.value);
          }}
        />
        {error("description")}
      </label>
      <div className="two">
        {fields.map(([key, label, items]) => (
          <div key={key}>
            <Select
              required={!apiBase}
              label={label}
              items={items}
              value={draft[key] || ""}
              onChange={(v) => change(key, v)}
            />
            {error(key)}
          </div>
        ))}
      </div>
    </>
  );
}
