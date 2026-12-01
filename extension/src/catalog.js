// 화면에 보여 줄 상품 목록을 계산하는 순수 함수들.
import { discountPercent } from "./parse.js";

/**
 * @param {Record<string, { items: object[] }>} slots 키는 "브랜드:성별:카테고리"
 * @param {string} category
 * @returns {object[]} 해당 카테고리 상품. 남성·여성 페이지에 모두 나온 상품은 하나로 합친다.
 */
export function flattenCategory(slots, category) {
  const byId = new Map();
  for (const [key, slot] of Object.entries(slots)) {
    if (!key.endsWith(`:${category}`)) continue;
    for (const item of slot.items) byId.set(item.id, item);
  }
  return [...byId.values()];
}

function matchesGender(product, gender) {
  return gender === "all" || product.gender === "U" || product.gender === gender;
}

/**
 * @param {object[]} products
 * @param {{ gender: string, brands: string[], minPrice: number | null, maxPrice: number | null, onlySale: boolean, hideSoldOut: boolean, query?: string }} filter
 *   query는 띄어 쓴 단어가 이름에 모두 들어 있어야 한다.
 * @returns {object[]}
 */
export function filterProducts(products, filter) {
  const words = (filter.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return products.filter(
    (p) =>
      words.every((word) => p.name.toLowerCase().includes(word)) &&
      matchesGender(p, filter.gender) &&
      filter.brands.includes(p.brand) &&
      (filter.minPrice === null || p.price >= filter.minPrice) &&
      (filter.maxPrice === null || p.price <= filter.maxPrice) &&
      (!filter.onlySale || p.onSale) &&
      !(filter.hideSoldOut && p.soldOut === true),
  );
}

const COMPARATORS = {
  low: (a, b) => a.price - b.price,
  high: (a, b) => b.price - a.price,
  off: (a, b) => discountPercent(b) - discountPercent(a) || a.price - b.price,
};

/**
 * @param {object[]} products
 * @param {"low" | "high" | "off"} sort
 * @returns {object[]} 새 배열
 */
export function sortProducts(products, sort) {
  return [...products].sort(COMPARATORS[sort] ?? COMPARATORS.low);
}

/**
 * @param {object[]} products
 * @returns {Record<string, number>}
 */
export function countByBrand(products) {
  const counts = {};
  for (const p of products) counts[p.brand] = (counts[p.brand] ?? 0) + 1;
  return counts;
}

/**
 * @param {object[]} wishes
 * @param {string[]} brandOrder
 * @returns {{ groups: Array<{ brand: string, items: object[], subtotal: number }>, total: number }}
 */
export function groupWishlist(wishes, brandOrder) {
  const sum = (items) => items.reduce((acc, item) => acc + item.price, 0);
  const groups = brandOrder
    .map((brand) => ({ brand, items: wishes.filter((w) => w.brand === brand) }))
    .filter((group) => group.items.length > 0)
    .map((group) => ({ ...group, subtotal: sum(group.items) }));
  return { groups, total: sum(groups.flatMap((group) => group.items)) };
}
