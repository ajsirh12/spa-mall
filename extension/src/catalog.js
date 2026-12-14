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

/**
 * 찜했을 때와 지금의 가격 차이.
 * @param {{ price: number, wishedPrice?: number }} wish
 * @returns {{ from: number, diff: number } | null} diff는 내렸으면 음수. 그대로이거나 찜했을 때 가격을 모르면 null
 */
export function priceChange(wish) {
  if (typeof wish.wishedPrice !== "number" || wish.wishedPrice === wish.price) return null;
  return { from: wish.wishedPrice, diff: wish.price - wish.wishedPrice };
}

/**
 * 상품을 누르면 열 주소. 무신사는 상품 주소가 앱과 연결되어 있지 않아, 폰에서는 앱을 여는 주소로 바꾼다.
 * 앱이 없으면 두 경우 모두 상품 웹 페이지로 간다.
 * @param {{ brand: string, url: string }} product
 * @param {"android" | "ios" | null} phone
 * @returns {string}
 */
export function productLink(product, phone) {
  if (!phone || product.brand !== "musinsa") return product.url;
  const web = encodeURIComponent(product.url);
  // 안드로이드는 앱을 직접 부른다. 무신사의 앱 연결 주소를 거치면 브라우저가 앱으로 이동할지 한 번 더 묻는다.
  if (phone === "android") {
    return `intent://web?link=${web}#Intent;scheme=musinsaad;package=com.musinsa.store;S.browser_fallback_url=${web};end`;
  }
  // 아이폰은 무신사가 앱으로 바로 열도록 등록해 둔 주소(/PvkC/)여야 묻지 않고 앱이 열린다.
  // 무신사 사이트의 "앱으로 이동" 단추가 쓰는 /ANAQ는 등록되어 있지 않아 한 번 묻는다(2026-12-14 아이폰에서 확인).
  const inApp = `musinsaad://web?link=${web}`;
  const query = new URLSearchParams({ pid: "internal", is_retargeting: "true", af_dp: inApp, deep_link_value: inApp, af_ios_url: product.url });
  return `https://musinsa.onelink.me/PvkC/?${query}`;
}

/**
 * 묶음 버튼 중 지금 선택과 딱 맞는 것을 찾는다.
 * @param {string[]} hiddenBrands 끈 브랜드
 * @param {Array<{ key: string, group: string }>} brands
 * @returns {string | null} 끈 브랜드가 없으면 "all", 한 묶음만 켜져 있으면 그 묶음, 그 밖에는 null
 */
export function brandPreset(hiddenBrands, brands) {
  const shown = brands.filter((brand) => !hiddenBrands.includes(brand.key));
  if (shown.length === brands.length) return "all";
  if (shown.length === 0) return null;
  const group = shown[0].group;
  const wholeGroup = brands.filter((brand) => brand.group === group);
  return shown.length === wholeGroup.length && shown.every((brand) => brand.group === group) ? group : null;
}

/**
 * @param {string} preset "all" 또는 묶음
 * @param {Array<{ key: string, group: string }>} brands
 * @returns {string[]} 그 묶음만 보려면 꺼야 하는 브랜드
 */
export function hiddenForPreset(preset, brands) {
  return brands.filter((brand) => preset !== "all" && brand.group !== preset).map((brand) => brand.key);
}
