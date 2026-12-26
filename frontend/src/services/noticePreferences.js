import { apiBase } from "./api";

export const categories = [
  ["message", "Yeni mesajlar"],
  ["exchange_pending", "Takas teklifleri"],
  ["exchange_status", "Takas süreci"],
  ["review_received", "Değerlendirmeler"],
];

function key(id) {
  return "noticeFilters:" + (apiBase ? apiBase + ":" + id : "demo");
}

export function readPreferences(id) {
  const saved = JSON.parse(localStorage.getItem(key(id)) || "{}");
  return Object.fromEntries(categories.map(([name]) => [name, saved?.[name] !== false]));
}

export function savePreferences(id, values) {
  localStorage.setItem(key(id), JSON.stringify(values));
}

export function showNotice(kind, values) {
  const category = kind?.startsWith("exchange_") && kind !== "exchange_pending" ? "exchange_status" : kind;
  return values[category] !== false;
}
