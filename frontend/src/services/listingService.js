import { levels, modes, normalize } from "../data";

export function findCatalogSkill(title, skills) {
  return skills?.find((skill) => normalize(skill.name) === normalize(title));
}

export const catalogSkillError = "Bu hizmet adı katalogda yok. Önerilen becerilerden birini yaz.";

export function emptyListing() {
  return {
    title: "",
    category: "",
    description: "",
    mode: modes[0],
    level: levels[1],
    priority: "Normal",
    active: true,
  };
}

export function validateListing(draft, wanted) {
  const errors = {};
  if (!draft.title.trim())
    errors.title = wanted
      ? "Aradığın hizmetin adını yaz."
      : "Hizmet adını yaz.";
  if (!draft.category) errors.category = "Bir kategori seç.";
  if (!draft.description.trim()) errors.description = "Kısa bir açıklama yaz.";
  if (!draft.mode) errors.mode = "Hizmet biçimini seç.";
  if (!draft.level) errors.level = "Deneyim seviyesini seç.";
  if (wanted && !draft.priority) errors.priority = "Öncelik seç.";
  return errors;
}

export function updateListings(profile, kind, index, entry) {
  const list = profile[kind];
  const updated =
    entry === null
      ? list.filter((_, i) => i !== index)
      : index === -1
        ? [...list, { ...entry, id: crypto.randomUUID() }]
        : list.map((item, i) => (i === index ? entry : item));
  return { ...profile, [kind]: updated };
}

// Demo writes must succeed before the editor closes.
export function persistProfile(profile) {
  try {
    sessionStorage.setItem("demoProfile", JSON.stringify(profile));
  } catch {
    throw new Error(
      "Değişiklik kaydedilemedi. Tarayıcının depolama iznini ve boş alanını kontrol et.",
    );
  }
}
