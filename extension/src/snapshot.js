// 브라우저 없이(Node에서) 모든 목록을 수집해 웹 화면이 읽을 결과를 만든다.
import { BRANDS, BRAND_KEYS, CATEGORIES, GENDERS, hasList } from "./brands.js";
import { fetchBrandItems } from "./fetch-items.js";
import { toProducts } from "./parse.js";
import { slotKey, decideSlotUpdate } from "./slots.js";

const DELAY_BETWEEN_REQUESTS_MS = 700;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/**
 * 브랜드 사이트에서 목록 하나를 받아 상품으로 바꾼다.
 * @param {string} brand
 * @param {string} gender
 * @param {string} category
 * @returns {Promise<object[]>}
 */
export async function fetchProducts(brand, gender, category) {
  const origin = new URL(BRANDS[brand].home).origin;
  const result = await fetchBrandItems(brand, BRANDS[brand].queries[gender][category], origin);
  if (!result.ok) throw new Error(result.error);
  return toProducts(brand, result.items, { gender, category, now: Date.now() });
}

async function collectBrand(brand, previous, fetchOne, { now, delayMs }) {
  const collected = {};
  for (const { key: category } of CATEGORIES) {
    for (const { key: gender } of GENDERS) {
      if (!hasList(brand, gender, category)) continue;
      const key = slotKey(brand, gender, category);
      let items = null;
      let error;
      try {
        items = await fetchOne(brand, gender, category);
      } catch (caught) {
        error = messageOf(caught);
      }
      collected[key] = decideSlotUpdate(previous[key], items, now(), error);
      if (delayMs > 0) await sleep(delayMs);
    }
  }
  return collected;
}

/**
 * 모든 브랜드·성별·카테고리를 수집한다. 브랜드끼리는 동시에, 한 브랜드 안에서는 차례로 받는다.
 * 실패한 목록은 이전 상품을 유지한다.
 * @param {Record<string, object>} previous 이전 수집 결과(슬롯)
 * @param {(brand: string, gender: string, category: string) => Promise<object[]>} [fetchOne]
 * @param {{ now?: () => number, delayMs?: number }} [options]
 * @returns {Promise<Record<string, object>>} 새 슬롯
 */
export async function collectSlots(previous, fetchOne = fetchProducts, { now = Date.now, delayMs = DELAY_BETWEEN_REQUESTS_MS } = {}) {
  const perBrand = await Promise.all(BRAND_KEYS.map((brand) => collectBrand(brand, previous, fetchOne, { now, delayMs })));
  return Object.assign({}, ...perBrand);
}
