// chrome.storage.local 읽기·쓰기. 모든 데이터는 이 브라우저 안에만 저장된다.

const DEFAULTS = { slots: {}, wishes: {}, prefs: {} };

/** @returns {Promise<{ slots: object, wishes: object, prefs: object }>} */
export function loadAll() {
  return chrome.storage.local.get(DEFAULTS);
}

/**
 * @param {string} key
 * @param {(prev: object | undefined) => object} update
 * @returns {Promise<object>} 저장한 슬롯
 */
export async function updateSlot(key, update) {
  const { slots } = await chrome.storage.local.get({ slots: {} });
  const next = update(slots[key]);
  await chrome.storage.local.set({ slots: { ...slots, [key]: next } });
  return next;
}

/** @param {Record<string, object>} wishes */
export function saveWishes(wishes) {
  return chrome.storage.local.set({ wishes });
}

/** @param {object} prefs */
export function savePrefs(prefs) {
  return chrome.storage.local.set({ prefs });
}
