import {
  modes,
  normalize,
  people,
  matchSamples,
  sampleProfile,
} from "../data.js";

function compatible(item, person, city) {
  if (item.active === false) return false;
  const local = city === person.city;
  const online = item.mode !== modes[1] && person.mode !== modes[1];
  const inPerson = local && item.mode !== modes[0] && person.mode !== modes[0];
  return online || inPerson;
}

export function matches(profile, blocked = []) {
  const hidden = profile.hiddenMatches ?? [];
  return people.flatMap((person) => {
    if (
      person.id === profile.id ||
      blocked.includes(person.id) ||
      hidden.includes(person.id)
    )
      return [];
    function findPair(entries, titles) {
      for (const item of entries) {
        if (!compatible(item, person, profile.city)) continue;
        const counterpart = titles.find(
          (title) => normalize(title) === normalize(item.title),
        );
        if (counterpart) return { item, counterpart };
      }
    }
    const offer = findPair(profile.offered, person.wants);
    const want = findPair(profile.wanted, person.offers);
    if (!offer || !want) return [];
    return [
      {
        person,
        offer: offer.item,
        want: want.item,
        requested: want.counterpart,
        needed: offer.counterpart,
        ...matchSamples[person.id],
      },
    ];
  });
}

// The local adapter returns fixtures only. No AI endpoint is assumed.
export async function loadMatches(profile, blocked, preview = false) {
  return matches(
    preview
      ? { ...sampleProfile, hiddenMatches: profile.hiddenMatches }
      : profile,
    blocked,
  );
}
