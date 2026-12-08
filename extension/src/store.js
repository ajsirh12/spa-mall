// 데이터 읽기·쓰기.
// 확장 프로그램 안에서는 chrome.storage.local을 쓰고, 모든 데이터는 이 브라우저 안에만 저장된다.
// 일반 웹 페이지로 열면 상품은 수집 결과 파일에서 읽고, 찜과 설정은 이 기기(localStorage)에 저장한다.

const DEFAULTS = { slots: {}, wishes: {}, prefs: {} };
const SNAPSHOT_URL = "data.json";

const inExtension = () => Boolean(globalThis.chrome?.storage);
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const writeLocal = (key, value) => localStorage.setItem(key, JSON.stringify(value));

// 저장된 값이 깨져 있으면 버리고 빈 값으로 시작한다. 찜·설정 때문에 상품까지 못 보는 일은 없어야 한다.
function readLocal(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
}

async function loadFromWeb() {
  // 다시 수집한 뒤에 예전 파일이 보이지 않게, 매번 서버에 바뀌었는지 묻는다.
  const response = await fetch(SNAPSHOT_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error(`수집 결과를 불러오지 못했습니다 (${response.status})`);
  const { slots, collectedAt } = await response.json();
  if (!isObject(slots)) throw new Error("수집 결과 파일의 형식이 올바르지 않습니다");
  return { slots, collectedAt, wishes: readLocal("wishes"), prefs: readLocal("prefs") };
}

/** @returns {Promise<{ slots: object, wishes: object, prefs: object, collectedAt?: number }>} collectedAt은 웹에서만 있다 */
export function loadAll() {
  return inExtension() ? chrome.storage.local.get(DEFAULTS) : loadFromWeb();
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
  return inExtension() ? chrome.storage.local.set({ wishes }) : writeLocal("wishes", wishes);
}

/** @param {object} prefs */
export function savePrefs(prefs) {
  return inExtension() ? chrome.storage.local.set({ prefs }) : writeLocal("prefs", prefs);
}
