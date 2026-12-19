import { useEffect, useState } from "react";
import { emptyProfile, photo } from "../data";
import { apiBase, apiRequest } from "./api";
import { catalogSkillError, findCatalogSkill } from "./listingService";

export function useApiData(load, dependencies) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!apiBase) return;
    let current = true;
    setResult({});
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

export const fetchSkills = () => apiRequest("/skills");

export function listingView(row, skills) {
  return {
    ...row,
    title:
      skills.find((skill) => skill.id === row.skill_id)?.name ??
      `Beceri ${row.skill_id}`,
    cover: photo(7),
    active: true,
  };
}

export async function fetchPerson(id, actor, withReviews = false, catalog) {
  const [user, listings, skills] = await Promise.all([
    apiRequest(
      id === "me" ? "/users/me" : `/users/${id}`,
      "GET",
      undefined,
      actor,
    ),
    id === "me" ? null : apiRequest(`/users/${id}/services`),
    catalog ?? fetchSkills(),
  ]);
  const [rows, reviews] = await Promise.all([
    listings ?? apiRequest(`/users/${user.id}/services`),
    withReviews ? apiRequest(`/users/${user.id}/reviews`) : [],
  ]);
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
    bio: user.bio ?? "",
    remote: true,
    offered,
    wanted,
    reviews: published,
    skills,
    offers: offered.map((item) => item.title),
    wants: wanted.map((item) => item.title),
    rating: published.length
      ? (
          published.reduce((sum, row) => sum + row.rating, 0) / published.length
        ).toFixed(1)
      : null,
  };
}

export async function searchCommunity(query = "", peopleOnly = false, limit) {
  const params = new URLSearchParams({
    type: "offered",
    q: peopleOnly ? "" : query,
  });
  const [rows, skills] = await Promise.all([
    apiRequest(`/search?${params}`),
    fetchSkills(),
  ]);
  const ids = [...new Set(rows.map((row) => row.user_id))].slice(0, limit);
  const people = await Promise.all(
    ids.map((id) => fetchPerson(id, undefined, false, skills)),
  );
  const profiles = new Map(people.map((person) => [person.id, person]));
  const matching = peopleOnly
    ? ids.map((id) => rows.find((row) => row.user_id === id))
    : rows;
  return matching.map((row) => ({
    ...profiles.get(row.user_id),
    ...listingView(row, skills),
    id: row.user_id,
    listingId: row.id,
  }));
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
  const skill = findCatalogSkill(draft.title, profile.skills);
  if (!skill) throw new Error(catalogSkillError);
  const payload = {
    skill_id: skill.id,
    type: kind,
    description: draft.description.trim(),
  };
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
      fetchPerson(id, undefined, false, profile.skills),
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
          score: Math.round(row.match_score * 100),
          reason: "Aradığın hizmeti sunuyor ve sunduğun hizmeti arıyor.",
        }
      );
    }),
  );
  return rows.filter(Boolean);
}
