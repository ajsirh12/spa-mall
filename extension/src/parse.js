// 브랜드 페이지에서 읽은 카드 글자를 상품 객체로 바꾸는 순수 함수들.

const SALE_FLAGS = /가격인하|기간한정가격|옵션할인/;

/**
 * @param {string | undefined} text 예: "99,900원"
 * @returns {number | null}
 */
export function parsePrice(text) {
  const match = /\d[\d,]*/.exec(text ?? "");
  return match ? Number(match[0].replaceAll(",", "")) : null;
}

/**
 * @param {{ price: number, originalPrice: number | null }} product
 * @returns {number} 정가를 모르거나 할인이 없으면 0
 */
export function discountPercent(product) {
  const { price, originalPrice } = product;
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round((1 - price / originalPrice) * 100);
}

function parseUniqlo(raw, ctx) {
  const productNo = /\/products\/([A-Z0-9-]+)/i.exec(raw.href)?.[1];
  const priceText = /[\d,]+\s*원/.exec(raw.label)?.[0];
  return {
    productNo,
    name: raw.imageAlt || raw.label.split(",")[0].trim(),
    price: parsePrice(priceText),
    originalPrice: null,
    onSale: SALE_FLAGS.test(raw.label),
    gender: /UNISEX/.test(raw.label) ? "U" : ctx.gender,
    soldOut: null,
  };
}

const SPAO_GENDERS = { 우먼: "W", 맨: "M", 공용: "U" };

function parseSpao(raw, ctx) {
  const price = parsePrice(/판매가\s*([\d,]+)/.exec(raw.text)?.[1]);
  const listed = parsePrice(/출시가\s*([\d,]+)/.exec(raw.text)?.[1]);
  const originalPrice = listed && price && listed > price ? listed : null;
  const genderWord = /(우먼|맨|공용)\s+[A-Z0-9]/.exec(raw.text)?.[1];
  return {
    productNo: /itemNo=(\d+)/.exec(raw.href)?.[1],
    name: raw.name || raw.imageAlt,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: SPAO_GENDERS[genderWord] ?? ctx.gender,
    soldOut: /(^|\s)품절(\s|$)/.test(raw.text),
  };
}

const PARSERS = { uniqlo: parseUniqlo, spao: parseSpao };

/**
 * @param {string} brandKey
 * @param {Array<{href: string, label: string, text: string, name: string, imageAlt: string, image: string}>} raws
 * @param {{ gender: "M" | "W", category: string, now: number }} ctx
 * @returns {object[]} 이름·가격·상품 번호가 모두 있는 상품만, 중복 없이
 */
export function toProducts(brandKey, raws, ctx) {
  const parse = PARSERS[brandKey];
  if (!parse) throw new Error(`알 수 없는 브랜드: ${brandKey}`);

  const byId = new Map();
  for (const raw of raws) {
    const { productNo, ...fields } = parse(raw, ctx);
    if (!productNo || !fields.name || !fields.price) continue;
    const id = `${brandKey}:${productNo}`;
    if (byId.has(id)) continue;
    byId.set(id, {
      id,
      brand: brandKey,
      ...fields,
      imageUrl: raw.image || "",
      url: raw.href,
      category: ctx.category,
      collectedAt: ctx.now,
    });
  }
  return [...byId.values()];
}
