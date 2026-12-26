import React, { useId, useMemo } from "react";
import { buildCatalog } from "../discoverCatalog";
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
  const catalog = useMemo(
    () => buildCatalog(profile.skills, profile.categories),
    [profile.skills, profile.categories],
  );
  const category = catalog.categories.find((item) =>
    apiBase
      ? item.backendIds?.includes(draft.categoryId)
      : (categories[item.id] ?? item.name) === draft.category,
  );
  const options = category?.services ?? [];
  const existingService = draft.catalogSkillId
    ? catalog.serviceFor({ skill_id: draft.catalogSkillId })
    : options.find((item) => item.name === draft.title);
  const selected = draft.subcategory ?? (draft.title ? existingService?.id ?? "other" : "");
  const showOptions = category && draft.category_status !== "pending";

  function chooseCategory(name, id, newCategory) {
    set({
      ...draft,
      category: name,
      categoryId: id,
      newCategory,
      subcategory: "",
      catalogSkillId: undefined,
      title: !category || selected === "other" ? draft.title : "",
    });
  }

  function chooseSubcategory(value) {
    const service = options.find((item) => item.id === value);
    const skill = service && profile.skills?.find((item) =>
      item.category_id === draft.categoryId && catalog.serviceFor({ skill_id: item.id }) === service
    );
    set({
      ...draft,
      subcategory: value,
      catalogSkillId: skill?.id,
      title: service?.name ?? (selected === "" ? draft.title : ""),
    });
  }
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
      {apiBase && (
        <small>
          Hizmet biçimi ve deneyim seviyesi ilanına kaydedilir.
        </small>
      )}
      <div>
        {apiBase ? <>
          <label>Kategori
            <select name="category" required value={draft.newCategory !== undefined ? "new" : draft.categoryId ?? ""}
              disabled={draft.category_status === "pending"}
              onChange={(e) => {
                const id = e.target.value;
                const selected = profile.categories?.find((category) => category.id === Number(id));
                chooseCategory(selected?.name ?? "", selected?.id ?? "", id === "new" ? "" : undefined);
              }}>
              <option value="">Seçiniz</option>
              {draft.category_status === "pending" && <option value={draft.categoryId}>{draft.category_name} (Onay bekliyor)</option>}
              {profile.categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              <option value="new">Yeni kategori ekle</option>
            </select>
          </label>
          {draft.newCategory !== undefined && <label>Yeni kategori adı
            <input name="new-category" autoComplete="off" required minLength={2} maxLength={60} value={draft.newCategory} onChange={(e) => change("newCategory", e.target.value)} />
            <small>İlan, admin onayına kadar askıda kalır.</small>
          </label>}
        </> : <Select
          required={!apiBase}
          label="Kategori"
          items={catalog.categories.map((item) => categories[item.id] ?? item.name)}
          value={draft.category || ""}
          onChange={(v) => chooseCategory(v)}
        />}
        {error("category")}
      </div>
      {showOptions && (
        <label>
          Alt kategori
          <select name="subcategory" required value={selected}
            onChange={(event) => chooseSubcategory(event.target.value)}>
            <option value="">Seçiniz</option>
            {options.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
            <option value="other">Diğer</option>
          </select>
          {selected === "" && errors.title && (
            <small className="field-error" role="alert">Bir alt kategori seç.</small>
          )}
        </label>
      )}
      {(draft.newCategory !== undefined || draft.category_status === "pending" || selected === "other") && <label>
        {titleLabel}
        <input
          aria-label={titleLabel}
          name="title"
          autoComplete="off"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? titleErrorId : undefined}
          required
          maxLength={100}
          pattern={String.raw`.*\S.*`}
          value={draft.title}
          onChange={(e) => change("title", e.target.value)}
        />
        {error("title")}
      </label>}
      <label>
        Açıklama
        {apiBase && (draft.newCategory?.trim() || draft.category_status === "pending") &&
          <small> Kategori onayı için en az 70 karakter yaz. ({[...draft.description.trim()].length}/70)</small>}
        <textarea
          name="description"
          autoComplete="off"
          required
          minLength={apiBase && (draft.newCategory?.trim() || draft.category_status === "pending") ? 70 : 1}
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
