import React from "react";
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
      <small className="field-error" role="alert">
        {errors[key]}
      </small>
    );
  return (
    <>
      {apiBase ? (
        <label>
          {wanted ? "Aranan hizmet adı" : "Hizmet adı"}
          <select
            required
            value={draft.skill_id || ""}
            onChange={(e) => change("skill_id", Number(e.target.value))}
          >
            <option value="">Beceri seç</option>
            {profile.skills?.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.name}
              </option>
            ))}
          </select>
          {error("title")}
        </label>
      ) : (
        <>
          <label>
            {management && wanted ? "Aranan hizmet adı" : "Hizmet adı"}
            <input
              required
              maxLength={100}
              pattern={String.raw`.*\S.*`}
              value={draft.title}
              onChange={(e) => change("title", e.target.value)}
            />
            {error("title")}
          </label>
          <div>
            <Select
              required
              label="Kategori"
              items={categories}
              value={draft.category}
              onChange={(v) => change("category", v)}
            />
            {error("category")}
          </div>
        </>
      )}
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
      {!apiBase && (
        <div className="two">
          {fields.map(([key, label, items]) => (
            <div key={key}>
              <Select
                required
                label={label}
                items={items}
                value={draft[key]}
                onChange={(v) => change(key, v)}
              />
              {error(key)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
