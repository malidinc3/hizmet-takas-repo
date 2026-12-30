import { useEffect, useState } from "react";
import { emptyProfile, photo } from "../data";
import { apiBase, apiRequest } from "./api";

export function useApiData(load, dependencies, keepPrevious = false) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!apiBase) return;
    let current = true;
    if (!keepPrevious) setResult({});
    load().then(
      (data) => {
        if (current) setResult({ data });
      },
      (error) => {
        if (current) setResult({ error: error.message });
      },
    );
    return () => {
      current = false;
    };
  }, dependencies);
  return result;
}

// Check only the newest notification so unchanged inboxes do not reload every profile.
export function useInboxRefresh(actor, refresh) {
  useEffect(() => {
    if (!actor || !apiBase) return;
    let active = true;
    let checking = false;
    let latest;
    async function check() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const [notice] = await apiRequest("/notifications?limit=1&activity=true", "GET", undefined, actor);
        if (!active) return;
        const next = notice?.id ?? 0;
        if (latest !== next && (latest !== undefined || next > 0)) refresh((value) => value + 1);
        latest = next;
      } catch {
        // Keep the current view and retry on the next interval or when the tab returns.
      } finally {
        checking = false;
      }
    }
    check();
    const timer = setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [actor, refresh]);
}

const catalogRequests = new Map();

function publicCatalog(path, ttl) {
  const cached = catalogRequests.get(path);
  if (cached && cached.expires > Date.now()) return cached.request;

  const entry = { expires: Infinity };
  entry.request = apiRequest(path).then((rows) => {
    if (!Array.isArray(rows)) {
      catalogRequests.delete(path);
      return [];
    }
    entry.expires = Date.now() + ttl;
    return rows;
  }).catch((error) => {
    catalogRequests.delete(path);
    throw error;
  });
  catalogRequests.set(path, entry);
  return entry.request;
}

export const fetchSkills = () => publicCatalog("/skills?include_category=true", 60_000);
export const fetchDistricts = (cityId) => publicCatalog(`/cities/${cityId}/districts`, 600_000);
export const fetchCities = () => publicCatalog("/cities", 600_000);

export const deliveryNames = { online: "Çevrim içi", in_person: "Yüz yüze", hybrid: "Her ikisi de" };
export const levelNames = { beginner: "Başlangıç", intermediate: "Orta", advanced: "İleri", any: "Fark etmez" };
const priorityNames = { low: "Düşük", normal: "Normal", high: "Yüksek" };
export const codeFor = (labels, label) => Object.keys(labels).find((key) => labels[key] === label);

async function profileDetails(id, actor, withPortfolio) {
  const own = id === "me";
  const [info, cities, portfolio] = await Promise.all([
    apiRequest(`/users/${id}/details`, "GET", undefined, actor).catch(() => null),
    fetchCities().catch(() => []),
    withPortfolio ? apiRequest(`/users/${id}/portfolio?limit=100`).catch(() => []) : [],
  ]);
  const city = cities.find((row) => row.id === info?.city_id);
  const districts = city && info?.district_id ? await fetchDistricts(city.id).catch(() => []) : [];
  return {
    ...(own && { cityCatalogue: cities }),
    ...(city && { city: city.name, cityId: city.id, district: districts.find((row) => row.id === info.district_id)?.name || "" }),
    ...(info?.avatar_url && { image: apiBase + info.avatar_url, serverAvatar: apiBase + info.avatar_url }),
    ...(withPortfolio && { portfolio: portfolioView(portfolio) }),
  };
}

export function portfolioView(rows) {
  return Array.isArray(rows) ? rows.map((row) => ({ ...row, description: row.description || "", serviceId: row.service_id, image: row.image_url ? apiBase + row.image_url : "" })) : [];
}

export async function updateProfileLocation(profile) {
  const city = profile.cityCatalogue?.find((row) => row.name === profile.city);
  if (profile.cityCatalogue?.length) {
    if (profile.city && !city) throw new Error("Katalogdan bir il seç.");
    const districts = city && profile.district ? await fetchDistricts(city.id) : [];
    const district = districts.find((row) => row.name === profile.district);
    if (profile.district && !district) throw new Error("Seçtiğin ilde geçerli bir ilçe seç.");
    await apiRequest("/users/me/location", "PATCH", { city_id: city?.id ?? null, district_id: district?.id ?? null }, profile.id);
  }
}

export async function uploadAvatar(profile) {
  const contents = await (await fetch(profile.image)).blob();
  await apiRequest("/users/me/avatar", "PUT", contents, profile.id);
  return `${apiBase}/users/${profile.id}/avatar?v=${Date.now()}`;
}
export const fetchCategories = () => publicCatalog("/categories", 60_000);

export function listingView(row, skills) {
  const skill = skills.find((item) => item.id === row.skill_id);
  return {
    ...row,
    catalogSkillId: row.title == null ? row.skill_id : undefined,
    title:
      row.title ?? skill?.name ??
      `Beceri ${row.skill_id}`,
    cover: photo(7),
    category: row.category_name,
    categoryId: row.category_id ?? skill?.category_id,
    mode: deliveryNames[row.delivery_mode ?? "online"],
    ...(row.experience_level && { level: levelNames[row.experience_level] }),
    ...(row.need_priority && { priority: priorityNames[row.need_priority] }),
    active: !row.paused && (!row.category_status || row.category_status === "approved"),
  };
}

export async function fetchPerson(id, actor, withReviews = false, catalog, {
  withAvatar = false, withLocation = false, withPortfolio = withReviews,
} = {}) {
  const [user, listings, skills, publicReviews, categories, extras, portfolio, avatar] = await Promise.all([
    apiRequest(
      id === "me" ? "/users/me" : `/users/${id}`,
      "GET",
      undefined,
      actor,
    ),
    id === "me" ? apiRequest("/users/me/services", "GET", undefined, actor) : apiRequest(`/users/${id}/services`),
    catalog ?? fetchSkills(),
    withReviews && id !== "me" ? apiRequest(`/users/${id}/reviews`) : [],
    id === "me" || withReviews ? fetchCategories() : [],
    id === "me" || withReviews || withLocation ? profileDetails(id, actor, id !== "me" && withPortfolio) : {},
    id === "me" ? apiRequest("/users/me/portfolio?limit=100", "GET", undefined, actor).catch(() => []) : [],
    withAvatar && !withLocation && !withReviews ? apiRequest(`/users/${id}/details`).catch(() => null) : null,
  ]);
  const rows = Array.isArray(listings) ? listings : await apiRequest(`/users/${user.id}/services`);
  const reviews = withReviews && id === "me" ? await apiRequest(`/users/${user.id}/reviews`) : publicReviews;
  const offered = rows
    .filter((row) => row.type === "offered")
    .map((row) => listingView(row, skills));
  const wanted = rows
    .filter((row) => row.type === "wanted")
    .map((row) => listingView(row, skills));
  const published = await Promise.all(
    reviews.map(async (review) => ({
      ...review,
      published: true,
      author: (await apiRequest(`/users/${review.reviewer_id}`)).name,
      text: review.comment,
    })),
  );
  return {
    ...emptyProfile,
    ...user,
    ...extras,
    ...(avatar?.avatar_url && { image: apiBase + avatar.avatar_url }),
    ...(id === "me" && { portfolio: portfolioView(portfolio) }),
    bio: user.bio ?? "",
    remote: true,
    offered,
    wanted,
    reviews: published,
    skills,
    categories,
    offers: offered.map((item) => item.title),
    wants: wanted.map((item) => item.title),
    rating: published.length
      ? (
          published.reduce((sum, row) => sum + row.rating, 0) / published.length
        ).toFixed(1)
      : null,
  };
}

export async function searchCommunity(query = "", { catalog, matches, filters = {}, viewerId } = {}) {
  const params = new URLSearchParams({
    type: "offered",
    q: query,
  });
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) value.forEach((entry) => params.append(key, entry));
    else if (value != null && value !== "") params.set(key, value);
  }
  const [found, skills] = await Promise.all([
    apiRequest(`/search?${params}`, "GET", undefined, viewerId),
    catalog ?? fetchSkills(),
  ]);
  const pageSize = filters.limit ? filters.limit - 1 : found.length;
  const visible = found.filter((row) => row.user_id !== viewerId).slice(0, pageSize);
  const rows = matches ? visible.filter(matches) : visible;
  const ids = [...new Set(rows.map((row) => row.user_id))];
  const [people, cities] = await Promise.all([
    Promise.all(ids.map((id) => fetchPerson(id, undefined, false, skills, { withLocation: true }))),
    fetchCities().catch(() => []),
  ]);
  const profiles = new Map(people.map((person) => [person.id, person]));
  const items = rows.map((row) => {
    const person = profiles.get(row.user_id);
    const city = cities.find((entry) => entry.id === row.city_id);
    return {
      ...person,
      ...listingView(row, skills),
      ...(city && city.id !== person.cityId && { city: city.name, cityId: city.id, district: "" }),
      id: row.user_id,
      listingId: row.id,
    };
  });
  return { items, hasNext: found.length > pageSize };
}

export async function changeListing(profile, kind, index, draft) {
  const previous = profile[kind][index];
  if (!draft)
    return apiRequest(
      `/services/${previous.id}`,
      "DELETE",
      undefined,
      profile.id,
    );
  const payload = {
    type: kind,
    description: draft.description.trim(),
    ...(draft.catalogSkillId
      ? { skill_id: draft.catalogSkillId }
      : {
          title: draft.title.trim(),
          ...(draft.newCategory?.trim()
            ? { new_category: draft.newCategory.trim() }
            : { category_id: Number(draft.categoryId) }),
        }),
  };
  if (profile.cityCatalogue?.length) {
    const mode = codeFor(deliveryNames, draft.mode) || "online";
    const city = profile.cityCatalogue.find((row) => row.name === profile.city);
    if (mode !== "online" && !city) throw new Error("Yüz yüze veya hibrit ilan için profilinde il seç.");
    Object.assign(payload, {
      delivery_mode: mode,
      city_id: city?.id ?? null,
      experience_level: codeFor(levelNames, draft.level) ?? null,
      need_priority: kind === "wanted" ? codeFor(priorityNames, draft.priority) ?? null : null,
    });
  }
  return listingView(
    await apiRequest(
      previous ? `/services/${previous.id}` : "/services",
      previous ? "PATCH" : "POST",
      payload,
      profile.id,
    ),
    profile.skills,
  );
}

export async function saveMatchPreferences(profile, draft, setProfile) {
  const locationChanged = draft.city !== profile.city || draft.district !== profile.district;
  const city = draft.cityCatalogue?.find((row) => row.name === draft.city);
  const changes = [];
  for (const kind of ["offered", "wanted"]) {
    for (const item of draft[kind]) {
      const previous = profile[kind].find((row) => row.id === item.id);
      if (!previous || item.active === false) continue;
      const delivery_mode = codeFor(deliveryNames, item.mode);
      if (!delivery_mode) throw new Error("Hizmet biçimini seç.");
      if (previous.mode === item.mode && draft.city === profile.city) continue;
      const city_id = city?.id ?? (draft.city === profile.city ? item.city_id : null);
      if (delivery_mode !== "online" && !city_id) throw new Error("Yüz yüze hizmet için il seç.");
      changes.push({ kind, id: item.id, payload: { delivery_mode, city_id: city_id ?? null } });
    }
  }
  if (locationChanged) {
    if (!draft.cityCatalogue?.length) throw new Error("İl listesi yüklenemedi. Tekrar dene.");
    await updateProfileLocation(draft);
    setProfile((old) => ({ ...old, city: draft.city, district: draft.district, cityId: city?.id }));
  }
  for (const { kind, id, payload } of changes) {
    const row = await apiRequest(`/services/${id}`, "PATCH", payload, profile.id);
    const saved = listingView(row, profile.skills);
    setProfile((old) => ({
      ...old,
      [kind]: old[kind].map((item) => item.id === id ? { ...item, ...saved } : item),
    }));
  }
}

export async function fetchMatches(profile) {
  const { matches } = await apiRequest(
    "/matches",
    "GET",
    undefined,
    profile.id,
  );
  const people = new Map(
    [...new Set(matches.map((row) => row.user_id))].map((id) => [
      id,
      fetchPerson(id, undefined, false, profile.skills, { withAvatar: true }),
    ]),
  );
  const rows = await Promise.all(
    matches.map(async (row) => {
      const person = await people.get(row.user_id);
      const offer = profile.offered.find(
        (item) => item.id === row.suggested_exchange_service_id,
      );
      const requested = person.offered.find(
        (item) => item.id === row.offered_service_id,
      );
      return (
        offer &&
        requested && {
          person: { ...person, listingId: requested.id },
          offer,
          requested: requested.title,
          score: row.match_source !== "catalog" && Number.isFinite(row.match_score)
            ? Math.round(row.match_score * 100)
            : null,
          catalogMatch: row.match_source === "catalog",
          reason: row.reason ?? "Aradığın hizmeti sunuyor ve sunduğun hizmeti arıyor.",
        }
      );
    }),
  );
  return rows.filter(Boolean);
}
