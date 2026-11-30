// 브랜드 상품 목록 API의 항목을 상품 객체로 바꾸는 순수 함수들.

/**
 * @param {{ price: number, originalPrice: number | null }} product
 * @returns {number} 정가를 모르거나 할인이 없으면 0
 */
export function discountPercent(product) {
  const { price, originalPrice } = product;
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round((1 - price / originalPrice) * 100);
}

const UNIQLO_GENDERS = { MEN: "M", WOMEN: "W", UNISEX: "U" };

function parseUniqlo(item, ctx) {
  const base = item.prices?.base?.value ?? null;
  const price = item.prices?.promo?.value ?? base;
  // 가격을 내린 상품도 base가 이미 내린 가격이라, 인하 전 가격은 알 수 없는 경우가 많다.
  const originalPrice = base && price && base > price ? base : null;
  const color = item.representativeColorDisplayCode;
  const mainImages = item.images?.main ?? {};
  return {
    productNo: item.productId,
    name: item.name,
    price,
    originalPrice,
    onSale: originalPrice !== null || (item.representative?.flags?.priceFlags ?? []).length > 0,
    gender: UNIQLO_GENDERS[item.genderCategory] ?? ctx.gender,
    soldOut: null,
    imageUrl: (mainImages[color] ?? Object.values(mainImages)[0])?.image ?? "",
    url: `https://www.uniqlo.com/kr/ko/products/${item.productId}/${item.priceGroup ?? "00"}?colorDisplayCode=${color}`,
  };
}

const SPAO_GENDERS = { 우먼: "W", 맨: "M", 공용: "U" };
const SPAO_IMAGE_BASE = "https://spao-item.elandrs.com/";

function parseSpao(item, ctx) {
  const price = item.sellprice ?? null;
  const originalPrice = item.orgSellprice > price ? item.orgSellprice : null;
  const genderWord = (item.itemFlags ?? []).find((flag) => flag in SPAO_GENDERS);
  return {
    productNo: item.itemNo,
    name: item.itemName,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: SPAO_GENDERS[genderWord] ?? ctx.gender,
    soldOut: item.soldOutYn === "Y",
    imageUrl: item.representImagePath ? `${SPAO_IMAGE_BASE}${item.representImagePath}` : "",
    url: `https://www.spao.com/i/item?itemNo=${item.itemNo}&lowerVendNo=${item.lowerVendNo ?? ""}`,
  };
}

const PARSERS = { uniqlo: parseUniqlo, spao: parseSpao };

/**
 * @param {string} brandKey
 * @param {object[]} items 브랜드 API가 돌려준 상품 항목
 * @param {{ gender: "M" | "W", category: string, now: number }} ctx
 * @returns {object[]} 이름·가격·상품 번호가 모두 있는 상품만, 중복 없이
 */
export function toProducts(brandKey, items, ctx) {
  const parse = PARSERS[brandKey];
  if (!parse) throw new Error(`알 수 없는 브랜드: ${brandKey}`);

  const byId = new Map();
  for (const item of items) {
    const { productNo, ...fields } = parse(item, ctx);
    if (!productNo || !fields.name || !fields.price) continue;
    const id = `${brandKey}:${productNo}`;
    if (byId.has(id)) continue;
    byId.set(id, { id, brand: brandKey, ...fields, category: ctx.category, collectedAt: ctx.now });
  }
  return [...byId.values()];
}
