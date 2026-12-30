import { apiBase } from "./api";

function accessDetails(profile, details) {
  const key = JSON.stringify([apiBase, profile.id, profile.email]);
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("hizmet-takasi", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("profile-details");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(
        "profile-details",
        details !== undefined ? "readwrite" : "readonly",
      );
      const store = transaction.objectStore("profile-details");
      const result = details === null ? store.delete(key) : store.get(key);
      if (details)
        result.onsuccess = () =>
          store.put({ ...result.result, ...details }, key);
      transaction.oncomplete = () => {
        db.close();
        resolve(result.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

export function removeProfileDetails(profile) {
  return accessDetails(profile, null);
}

export async function restoreProfileDetails(profile) {
  const details = await accessDetails(profile).catch(() => undefined);
  const applyListingDetails = (rows) =>
    rows.map((row) => ({ ...row, ...details?.listingDetails?.[row.id], mode: row.mode }));
  return {
    ...profile,
    ...details,
    ...(profile.cityId && { city: profile.city, district: profile.district }),
    ...(profile.serverAvatar && { image: profile.serverAvatar }),
    portfolio: [...(profile.portfolio ?? []), ...(details?.portfolio ?? []).filter((work) => typeof work.id !== "number")],
    offered: applyListingDetails(profile.offered),
    wanted: applyListingDetails(profile.wanted),
  };
}

export async function saveProfileDetails(profile, details) {
  try {
    await accessDetails(profile, details);
  } catch {
    throw new Error(
      "Tarayıcıya kaydedilemedi. Depolama izinlerini ve boş alanı kontrol et.",
    );
  }
}
